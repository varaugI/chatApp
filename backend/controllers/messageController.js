const Message = require('../models/Message');
const User = require('../models/User');
const mongoose = require('mongoose');

exports.sendMessage = async (req, res) => {
  try {
    const { receiverId, content, messageType = 'text' } = req.body;
    const senderId = req.user.userId;

    // Validate receiver exists
    const receiver = await User.findById(receiverId);
    if (!receiver || !receiver.isActive) {
      return res.status(404).json({ 
        success: false,
        msg: 'Receiver not found' 
      });
    }

    // Check if sender is blocked by receiver
    const isBlocked = receiver.blockedUsers.includes(senderId);

    const message = new Message({
      sender: senderId,
      receiver: receiverId,
      content: content.trim(),
      messageType,
      blocked: isBlocked
    });

    await message.save();
    await message.populate('sender', 'username profilePhoto');

    res.status(201).json({ 
      success: true,
      data: { message } 
    });

  } catch (err) {
    console.error('Send message error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error', 
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

exports.getMessagesWithUser = async (req, res) => {
  try {
    const { userId } = req.params;
    const myId = req.user.userId;
    const { page = 1, limit = 50 } = req.query;

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ 
        success: false,
        msg: 'Invalid user ID' 
      });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const messages = await Message.find({
      $or: [
        { sender: myId, receiver: userId },
        { sender: userId, receiver: myId, blocked: false }
      ],
      deletedAt: null
    })
    .populate('sender', 'username profilePhoto')
    .populate('receiver', 'username profilePhoto')
    .sort({ createdAt: -1 })
    .limit(parseInt(limit))
    .skip(skip);

    // Mark messages as delivered
    await Message.updateMany(
      { sender: userId, receiver: myId, delivered: false },
      { delivered: true }
    );

    res.json({ 
      success: true,
      data: { 
        messages: messages.reverse(),
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          hasMore: messages.length === parseInt(limit)
        }
      } 
    });

  } catch (err) {
    console.error('Get messages error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error', 
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { messageIds } = req.body;
    const userId = req.user.userId;

    await Message.updateMany(
      { 
        _id: { $in: messageIds }, 
        receiver: userId,
        read: false 
      },
      { read: true }
    );

    res.json({ 
      success: true,
      msg: 'Messages marked as read' 
    });

  } catch (err) {
    console.error('Mark as read error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error' 
    });
  }
};