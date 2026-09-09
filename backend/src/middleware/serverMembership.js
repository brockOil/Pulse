const serverMembers = require('../models/serverMembers');

async function requireServerMember(req, res, next) {
  const { serverId } = req.params;
  try {
    const member = await serverMembers.getMember(serverId, req.user.id);
    if (!member) {
      return res.status(403).json({ message: 'not a member of this server', code: 'FORBIDDEN' });
    }
    req.membership = member;
    next();
  } catch (err) {
    next(err);
  }
}

function requireServerOwner(req, res, next) {
  if (!req.membership || req.membership.role !== 'owner') {
    return res.status(403).json({ message: 'owner privileges required', code: 'FORBIDDEN' });
  }
  next();
}

module.exports = { requireServerMember, requireServerOwner };
