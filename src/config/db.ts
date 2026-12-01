import mongoose from 'mongoose';
import { env } from './env';

export const connectDB = async (uri: string = env.MONGODB_URI): Promise<typeof mongoose> => {
  mongoose.set('strictQuery', true);

  return mongoose.connect(uri, {
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    autoIndex: env.NODE_ENV !== 'production',
  });
};

export const disconnectDB = async (): Promise<void> => {
  await mongoose.disconnect();
};
