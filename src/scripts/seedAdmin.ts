import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { User } from '../modules/auth/user.model';

export const seedAdmin = async (): Promise<void> => {
  // Clean up legacy embedded refreshTokens arrays if migrating from an earlier schema
  await User.updateMany(
    { refreshTokens: { $exists: true } },
    { $unset: { refreshTokens: '' } }
  );

  const existingAdmin = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });

  if (existingAdmin) {
    if (existingAdmin.role !== 'admin') {
      existingAdmin.role = 'admin';
      await existingAdmin.save();
    }
    console.log(`Admin account already exists: ${existingAdmin.email}`);
    return;
  }

  await User.create({
    name: env.ADMIN_NAME,
    email: env.ADMIN_EMAIL.toLowerCase(),
    password: env.ADMIN_PASSWORD,
    role: 'admin',
    isActive: true,
  });

  console.log(`Seeded admin account: ${env.ADMIN_EMAIL.toLowerCase()}`);
};

if (require.main === module) {
  connectDB()
    .then(seedAdmin)
    .then(() => disconnectDB())
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('Admin seeding failed:', err);
      process.exit(1);
    });
}
