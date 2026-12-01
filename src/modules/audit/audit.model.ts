import mongoose, { Document, Schema } from 'mongoose';

export interface IAuditLog extends Document {
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  userId?: string;
  role?: string;
  guestId?: string;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    method: { type: String, required: true },
    path: { type: String, required: true },
    statusCode: { type: Number, required: true },
    durationMs: { type: Number, required: true },
    userId: { type: String, index: true },
    role: { type: String },
    guestId: { type: String },
    ip: { type: String },
    userAgent: { type: String },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// Automatically expire audit logs after 30 days to keep DB lean
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
