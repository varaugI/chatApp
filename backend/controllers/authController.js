const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { validationResult } = require('express-validator');

// Generate JWT tokens
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { userId }, 
    process.env.ACCESS_TOKEN_SECRET, 
    { expiresIn: '15m' }
  );
  
  const refreshToken = jwt.sign(
    { userId }, 
    process.env.REFRESH_TOKEN_SECRET, 
    { expiresIn: '7d' }
  );
  
  return { accessToken, refreshToken };
};

// Sign up
exports.signup = async (req, res) => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        success: false,
        msg: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const { username, email, phone, password, gender, accountType } = req.body;

    // Check if user already exists
    const orConditions = [{ username }];
    if (email?.trim()) orConditions.push({ email: email.trim().toLowerCase() });
    if (phone?.trim()) orConditions.push({ phone: phone.trim() });

    const existingUser = await User.findOne({ $or: orConditions });
    
    if (existingUser) {
      let conflictField = 'username';
      if (existingUser.email === email?.trim().toLowerCase()) conflictField = 'email';
      if (existingUser.phone === phone?.trim()) conflictField = 'phone';
      
      return res.status(409).json({ 
        success: false,
        msg: `${conflictField.charAt(0).toUpperCase() + conflictField.slice(1)} already exists` 
      });
    }

    // Create new user
    const userData = {
      username: username.trim(),
      passwordHash: password, // Will be hashed by pre-save middleware
      gender,
      accountType
    };

    if (email?.trim()) userData.email = email.trim().toLowerCase();
    if (phone?.trim()) userData.phone = phone.trim();

    const newUser = new User(userData);
    await newUser.save();

    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(newUser._id);

    // Set refresh token as httpOnly cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.status(201).json({ 
      success: true,
      msg: 'User created successfully',
      data: {
        user: newUser,
        accessToken
      }
    });

  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error', 
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

// Login
exports.login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        success: false,
        msg: 'Validation failed', 
        errors: errors.array() 
      });
    }

    const { identifier, password } = req.body;
    const trimmedIdentifier = identifier.trim().toLowerCase();

    // Find user by username, email, or phone
    const user = await User.findOne({
      $or: [
        { username: identifier.trim() },
        { email: trimmedIdentifier },
        { phone: identifier.trim() }
      ],
      isActive: true
    });

    if (!user) {
      return res.status(401).json({ 
        success: false,
        msg: 'Invalid credentials' 
      });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ 
        success: false,
        msg: 'Invalid credentials' 
      });
    }

    // Update last seen
    user.lastSeen = new Date();
    await user.save();

    // Generate tokens
    const { accessToken, refreshToken } = generateTokens(user._id);

    // Set refresh token as httpOnly cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({ 
      success: true,
      msg: 'Login successful',
      data: {
        user,
        accessToken
      }
    });

  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ 
      success: false,
      msg: 'Server error', 
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

// Refresh token
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.cookies;
    
    if (!refreshToken) {
      return res.status(401).json({ 
        success: false,
        msg: 'Refresh token not provided' 
      });
    }

    const decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);
    const user = await User.findById(decoded.userId).select('-passwordHash');
    
    if (!user || !user.isActive) {
      return res.status(401).json({ 
        success: false,
        msg: 'User not found or inactive' 
      });
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(user._id);

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({ 
      success: true,
      data: {
        user,
        accessToken
      }
    });

  } catch (err) {
    res.status(401).json({ 
      success: false,
      msg: 'Invalid refresh token' 
    });
  }
};

// Logout
exports.logout = async (req, res) => {
  res.clearCookie('refreshToken');
  res.json({ 
    success: true,
    msg: 'Logged out successfully' 
  });
};