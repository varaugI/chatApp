const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { messageValidation } = require('../middleware/validation');
const { 
  sendMessage, 
  getMessagesWithUser, 
  markAsRead 
} = require('../controllers/messageController');

// Apply auth middleware to all routes
router.use(authMiddleware);

router.post('/', messageValidation, sendMessage);
router.get('/:userId', getMessagesWithUser);
router.patch('/mark-read', markAsRead);

module.exports = router;