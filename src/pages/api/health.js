import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await dbConnect();
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return res.status(503).json({
        status: 'ERROR',
        database: 'disconnected',
      });
    }
    await mongoose.connection.db.admin().ping();
    return res.status(200).json({
      status: 'OK',
      message: 'OrbitOS API is running',
      database: 'connected',
    });
  } catch (error) {
    console.error('Health check failed:', error.message);
    return res.status(503).json({
      status: 'ERROR',
      database: 'disconnected',
    });
  }
}
