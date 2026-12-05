const mongoose = require('mongoose');

const connectDB = async (uri = process.env.MONGODB_URI) => {
  if (!uri) {
    throw new Error('MONGODB_URI is not defined in environment variables.');
  }

  mongoose.set('sanitizeFilter', true);
  mongoose.set('strictQuery', true);

  const conn = await mongoose.connect(uri);
  return conn;
};

module.exports = connectDB;
