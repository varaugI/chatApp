const cron = require('node-cron');
const Message = require('../models/Message');
const User = require('../models/User');
const { sendEmail } = require('./email');

// Run every hour to send notification emails
cron.schedule('0 * * * *', async () => {
  try {
    console.log('Running email notification job...');
    
    // Find unread, unblocked messages older than 1 hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    const messages = await Message.find({
      read: false,
      blocked: false,
      createdAt: { $lt: oneHourAgo }
    })
    .populate('sender', 'username')
    .populate('receiver', 'email username');

    // Group messages by receiver
    const messagesByReceiver = {};
    messages.forEach(msg => {
      if (!msg.receiver.email) return;
      
      const receiverId = msg.receiver._id.toString();
      if (!messagesByReceiver[receiverId]) {
        messagesByReceiver[receiverId] = {
          receiver: msg.receiver,
          messages: []
        };
      }
      messagesByReceiver[receiverId].messages.push(msg);
    });

    // Send emails
    for (const [receiverId, data] of Object.entries(messagesByReceiver)) {
      try {
        const { receiver, messages } = data;
        const senderNames = [...new Set(messages.map(m => m.sender.username))];
        
        const subject = messages.length === 1 
          ? `New message from ${senderNames[0]}`
          : `${messages.length} new messages`;
        
        const text = messages.length === 1
          ? `You have a new message from ${senderNames[0]}. Log in to view it.`
          : `You have ${messages.length} new messages from ${senderNames.join(', ')}. Log in to view them.`;

        await sendEmail(receiver.email, subject, text);
        console.log(`Notification email sent to ${receiver.email}`);
        
      } catch (emailErr) {
        console.error(`Failed to send email to ${data.receiver.email}:`, emailErr);
      }
    }

  } catch (err) {
    console.error('Email notification job error:', err);
  }
});