const mongoose = require('mongoose');
const User = require('../models/User');
const LocalDb = require('../config/localDb');
const cloudinary = require('../utils/cloudinary');

const isMongooseConnected = () => mongoose.connection.readyState === 1;

// @desc    Update user profile
// @route   PUT /api/users/:id
const updateProfile = async (req, res) => {
  try {
    const targetId = req.params.id;

    // Only own profile
    if (targetId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const { username, bio, avatarBase64 } = req.body;
    let uploadedAvatarUrl = null;

    if (avatarBase64) {
      if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
        try {
          const result = await cloudinary.uploader.upload(avatarBase64, {
            folder: 'virtualdate/avatars',
            transformation: [{ width: 200, height: 200, crop: 'fill' }],
          });
          uploadedAvatarUrl = result.secure_url;
        } catch (cloudErr) {
          console.warn('Cloudinary upload failed, storing data URL fallback:', cloudErr.message);
          uploadedAvatarUrl = avatarBase64;
        }
      } else {
        uploadedAvatarUrl = avatarBase64;
      }
    }

    // 1. Try Mongoose if connected & valid ObjectId
    if (isMongooseConnected() && mongoose.Types.ObjectId.isValid(targetId)) {
      try {
        const user = await User.findById(targetId);
        if (user) {
          if (username) user.username = username;
          if (bio !== undefined) user.bio = bio;
          if (uploadedAvatarUrl) user.avatar = uploadedAvatarUrl;

          const updated = await user.save();
          return res.json({
            _id: updated._id,
            username: updated.username,
            email: updated.email,
            avatar: updated.avatar,
            bio: updated.bio,
          });
        }
      } catch (dbErr) {
        console.warn('Mongoose updateProfile failed, falling back to LocalDb:', dbErr.message);
      }
    }

    // 2. LocalDb fallback
    const updates = {};
    if (username) updates.username = username;
    if (bio !== undefined) updates.bio = bio;
    if (uploadedAvatarUrl) updates.avatar = uploadedAvatarUrl;

    const updatedLocal = LocalDb.updateUser(targetId, updates);
    if (!updatedLocal) {
      return res.status(404).json({ message: 'User not found' });
    }

    return res.json({
      _id: updatedLocal._id,
      username: updatedLocal.username,
      email: updatedLocal.email,
      avatar: updatedLocal.avatar,
      bio: updatedLocal.bio,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get user by ID
// @route   GET /api/users/:id
const getUserById = async (req, res) => {
  try {
    const targetId = req.params.id;
    if (isMongooseConnected() && mongoose.Types.ObjectId.isValid(targetId)) {
      try {
        const user = await User.findById(targetId).select('-passwordHash');
        if (user) return res.json(user);
      } catch (dbErr) {}
    }

    const localUser = LocalDb.findUser({ _id: targetId });
    if (!localUser) return res.status(404).json({ message: 'User not found' });

    const { passwordHash, ...safeUser } = localUser;
    res.json(safeUser);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { updateProfile, getUserById };
