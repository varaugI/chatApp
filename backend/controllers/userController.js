const User = require('../models/User');
const Message = require('../models/Message');
const mongoose = require('mongoose');

exports.blockUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const userId = req.user.userId;

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ 
        success: false,
        msg: 'Invalid user ID' 
      });
    }

    // Check if trying to block self
    if (userId === targetUserId) {
      return res.status(400).json({ 
        success: false,
        msg: "You can't block yourself" 
      });
    }

    // Check if target user exists
    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
      return res.status(404).json({ 
        success: false,
        msg: 'User not found' 
      });
    }

    const user = await User.findById(userId);
    
    if (!user.blockedUsers.includes(targetUserId)) {
      user.blockedUsers.push(targetUserId);
      await user.save();

      // Mark existing messages from blocked user as blocked
      await Message.updateMany(
        { sender: targetUserId, receiver: userId },
        { blocked: true }
      );
    }

    res.json({ 
      success: true,
      msg: 'User blocked successfully' 
    });

  } catch (err) {
    console.error('Block user error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error' 
    });
  }
};

exports.unblockUser = async (req, res) => {
  try {
    const targetUserId = req.params.id;
    const userId = req.user.userId;

    // Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ 
        success: false,
        msg: 'Invalid user ID' 
      });
    }

    const user = await User.findById(userId);
    const initialLength = user.blockedUsers.length;
    
    user.blockedUsers = user.blockedUsers.filter(
      id => id.toString() !== targetUserId
    );

    if (user.blockedUsers.length < initialLength) {
      await user.save();

      // Unblock messages from unblocked user
      await Message.updateMany(
        { sender: targetUserId, receiver: userId },
        { blocked: false }
      );
    }

    res.json({ 
      success: true,
      msg: 'User unblocked successfully' 
    });

  } catch (err) {
    console.error('Unblock user error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error' 
    });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId);
    
    if (!user) {
      return res.status(404).json({ 
        success: false,
        msg: 'User not found' 
      });
    }

    res.json({ 
      success: true,
      data: { user } 
    });

  } catch (err) {
    console.error('Get profile error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error' 
    });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const { username, email, phone, gender, profilePhoto } = req.body;
    const userId = req.user.userId;

    const updateData = {};
    
    if (username) updateData.username = username.trim();
    if (email) updateData.email = email.trim().toLowerCase();
    if (phone) updateData.phone = phone.trim();
    if (gender) updateData.gender = gender;
    if (profilePhoto) updateData.profilePhoto = profilePhoto;

    const user = await User.findByIdAndUpdate(
      userId, 
      updateData, 
      { new: true, runValidators: true }
    );

    res.json({ 
      success: true,
      msg: 'Profile updated successfully',
      data: { user } 
    });

  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern)[0];
      return res.status(409).json({ 
        success: false,
        msg: `${field.charAt(0).toUpperCase() + field.slice(1)} already exists` 
      });
    }

    console.error('Update profile error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error' 
    });
  }
};

exports.searchUsers = async (req, res) => {
  try {
    const { query, limit = 20 } = req.query;
    const userId = req.user.userId;

    if (!query || query.trim().length < 2) {
      return res.status(400).json({ 
        success: false,
        msg: 'Search query must be at least 2 characters' 
      });
    }

    const users = await User.find({
      $or: [
        { username: { $regex: query.trim(), $options: 'i' } },
        { email: { $regex: query.trim(), $options: 'i' } }
      ],
      _id: { $ne: userId },
      isActive: true
    })
    .select('username email profilePhoto')
    .limit(parseInt(limit));

    res.json({ 
      success: true,
      data: { users } 
    });

  } catch (err) {
    console.error('Search users error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error' 
    });
  }
};