const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ 
        success: false,
        msg: 'Access token required' 
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
    
    // Verify user still exists and is active
    const user = await User.findById(decoded.userId).select('isActive');
    if (!user || !user.isActive) {
      return res.status(401).json({ 
        success: false,
        msg: 'User not found or inactive' 
      });
    }

    req.user = decoded;
    next();

  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        success: false,
        msg: 'Access token expired' 
      });
    }
    
    return res.status(403).json({ 
      success: false,
      msg: 'Invalid access token' 
    });
  }
};

module.exports = authMiddleware;