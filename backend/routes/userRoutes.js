const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { 
  blockUser, 
  unblockUser, 
  getProfile, 
  updateProfile, 
  searchUsers 
} = require('../controllers/userController');

// Apply auth middleware to all routes
router.use(authMiddleware);

router.get('/me', getProfile);
router.patch('/me', updateProfile);
router.get('/search', searchUsers);
router.post('/block/:id', blockUser);
router.post('/unblock/:id', unblockUser);

module.exports = router;