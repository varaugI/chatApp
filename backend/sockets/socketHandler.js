const Message = require('../models/Message');
const User = require('../models/User');
const jwt = require('jsonwebtoken');

const activeUsers = new Map();

exports.socketHandler = (socket, io) => {
  // Authenticate socket connection
  socket.on('authenticate', async (token) => {
    try {
      const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
      const user = await User.findById(decoded.userId).select('isActive');
      
      if (!user || !user.isActive) {
        socket.emit('error', { message: 'Authentication failed' });
        return socket.disconnect();
      }
      
      socket.userId = decoded.userId;
      activeUsers.set(decoded.userId, socket.id);
      
      // Update user's last seen
      await User.findByIdAndUpdate(decoded.userId, { lastSeen: new Date() });
      
      socket.emit('authenticated', { success: true });
      
    } catch (err) {
      socket.emit('error', { message: 'Invalid token' });
      socket.disconnect();
    }
  });

  // Handle sending messages
  socket.on('send-message', async (data) => {
    try {
      const { to, content, messageType = 'text' } = data;
      const senderId = socket.userId;
      
      if (!senderId) {
        return socket.emit('error', { message: 'Not authenticated' });
      }

      // Validate receiver exists
      const receiver = await User.findById(to);
      if (!receiver || !receiver.isActive) {
        return socket.emit('error', { message: 'Receiver not found' });
      }

      // Check if sender is blocked
      const isBlocked = receiver.blockedUsers.includes(senderId);

      // Create message
      const message = new Message({
        sender: senderId,
        receiver: to,
        content: content.trim(),
        messageType,
        blocked: isBlocked,
        delivered: activeUsers.has(to) && !isBlocked
      });

      await message.save();
      await message.populate('sender', 'username profilePhoto');

      // Send to receiver if online and not blocked
      if (!isBlocked && activeUsers.has(to)) {
        io.to(activeUsers.get(to)).emit('new-message', message);
      }

      // Confirm to sender
      socket.emit('message-sent', { 
        messageId: message._id,
        delivered: message.delivered 
      });

    } catch (err) {
      console.error('Socket send message error:', err);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  // Handle message read status
  socket.on('mark-read', async (messageIds) => {
    try {
      if (!socket.userId || !Array.isArray(messageIds)) return;

      await Message.updateMany(
        { 
          _id: { $in: messageIds }, 
          receiver: socket.userId,
          read: false 
        },
        { read: true }
      );

      // Notify senders about read status
      const messages = await Message.find({ 
        _id: { $in: messageIds } 
      }).select('sender');

      messages.forEach(msg => {
        const senderSocketId = activeUsers.get(msg.sender.toString());
        if (senderSocketId) {
          io.to(senderSocketId).emit('message-read', { 
            messageId: msg._id,
            readBy: socket.userId 
          });
        }
      });

    } catch (err) {
      console.error('Socket mark read error:', err);
    }
  });

  // Handle typing indicators
  socket.on('typing-start', (data) => {
    const { to } = data;
    if (!socket.userId || !to) return;

    const receiverSocketId = activeUsers.get(to);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('user-typing', { 
        userId: socket.userId 
      });
    }
  });

  socket.on('typing-stop', (data) => {
    const { to } = data;
    if (!socket.userId || !to) return;

    const receiverSocketId = activeUsers.get(to);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('user-stop-typing', { 
        userId: socket.userId 
      });
    }
  });

  // Handle disconnect
  socket.on('disconnect', async () => {
    if (socket.userId) {
      activeUsers.delete(socket.userId);
      
      // Update last seen
      try {
        await User.findByIdAndUpdate(socket.userId, { lastSeen: new Date() });
      } catch (err) {
        console.error('Error updating last seen:', err);
      }
    }
  });

  // Handle errors
  socket.on('error', (err) => {
    console.error('Socket error:', err);
  });
};