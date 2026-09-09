const channelsModel = require('../models/channels');
const serverMembers = require('../models/serverMembers');

async function requireChannelMember(req, res, next) {
  const { channelId } = req.params;
  try {
    const channel = await channelsModel.getById(channelId);
    const member = channel ? await serverMembers.getMember(channel.server_id, req.user.id) : null;
    if (!channel || !member) {
      return res.status(403).json({ message: "not a member of this channel's server", code: 'FORBIDDEN' });
    }
    req.channel = channel;
    req.membership = member;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { requireChannelMember };
