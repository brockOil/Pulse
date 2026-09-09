const { getDb, admin } = require('../db/firestore');
const { ApiError } = require('../utils/errors');

function usersCol() {
  return getDb().collection('users');
}
function usernamesCol() {
  return getDb().collection('usernames'); // reservation docs: usernames/{username} -> { userId }
}
function emailsCol() {
  return getDb().collection('emails'); // reservation docs: emails/{email} -> { userId }
}

function toPublicUser(doc) {
  if (!doc) return null;
  const data = doc.data ? doc.data() : doc;
  const id = doc.id || data.id;
  return {
    id,
    username: data.username,
    email: data.email,
    avatar_url: data.avatar_url || null,
    status: data.status || 'offline',
    created_at: data.created_at,
  };
}

async function createUser({ username, email, passwordHash }) {
  const db = getDb();
  const usernameRef = usernamesCol().doc(username);
  const emailRef = emailsCol().doc(email);
  const userRef = usersCol().doc();

  await db.runTransaction(async (tx) => {
    const [uSnap, eSnap] = await Promise.all([tx.get(usernameRef), tx.get(emailRef)]);
    if (uSnap.exists || eSnap.exists) {
      throw new ApiError(409, 'username or email already in use', 'USER_EXISTS');
    }

    const created_at = admin.firestore.Timestamp.now();
    tx.set(userRef, {
      username,
      email,
      password_hash: passwordHash,
      avatar_url: null,
      status: 'offline',
      created_at,
    });
    tx.set(usernameRef, { userId: userRef.id });
    tx.set(emailRef, { userId: userRef.id });
  });

  const snap = await userRef.get();
  return { id: snap.id, ...snap.data() };
}

async function findByUsername(username) {
  const snap = await usersCol().where('username', '==', username).limit(1).get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { id: doc.id, ...doc.data() };
}

async function findByEmail(email) {
  const snap = await usersCol().where('email', '==', email).limit(1).get();
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { id: doc.id, ...doc.data() };
}

async function findById(id) {
  const doc = await usersCol().doc(id).get();
  if (!doc.exists) return null;
  return { id: doc.id, ...doc.data() };
}

async function isUsernameTaken(username, excludingUserId) {
  const snap = await usernamesCol().doc(username).get();
  if (!snap.exists) return false;
  if (excludingUserId && snap.data().userId === excludingUserId) return false;
  return true;
}

async function updateUser(userId, fields) {
  const db = getDb();
  const userRef = usersCol().doc(userId);

  if (fields.username !== undefined) {
    const currentSnap = await userRef.get();
    if (!currentSnap.exists) throw new ApiError(404, 'user not found', 'NOT_FOUND');
    const oldUsername = currentSnap.data().username;
    const newUsernameRef = usernamesCol().doc(fields.username);
    const oldUsernameRef = usernamesCol().doc(oldUsername);

    await db.runTransaction(async (tx) => {
      const newSnap = await tx.get(newUsernameRef);
      if (newSnap.exists && newSnap.data().userId !== userId) {
        throw new ApiError(409, 'username already in use', 'USERNAME_TAKEN');
      }
      tx.update(userRef, { username: fields.username });
      tx.set(newUsernameRef, { userId });
      if (oldUsername !== fields.username) tx.delete(oldUsernameRef);
    });
  }

  if (fields.avatar_url !== undefined) {
    await userRef.update({ avatar_url: fields.avatar_url });
  }

  const snap = await userRef.get();
  return { id: snap.id, ...snap.data() };
}

async function setStatus(userId, status) {
  await usersCol().doc(userId).update({ status });
}

module.exports = { createUser, findByUsername, findByEmail, findById, isUsernameTaken, updateUser, setStatus, toPublicUser };
