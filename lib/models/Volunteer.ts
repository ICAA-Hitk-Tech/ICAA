import { Schema, model, models, type Model } from "mongoose";
import type { VolunteerDoc } from "@/lib/types";

const VolunteerSchema = new Schema<VolunteerDoc>(
  {
    _id: {
      type: String,
      required: true
    },
    name: {
      type: String,
      required: true
    },
    passwordHash: {
      type: String, // missing until the invite is accepted
    },
    role: {
      type: String,
      enum: ["volunteer"],
      required: true
    },
    active: {
      type: Boolean,
      required: true,
      default: true
    },
    sessionVersion: {
      type: Number,
      default: 0
    },
    inviteHash: {
      type: String,
    },
    inviteExpires: {
      type: Date,
    },
  },
  {
    _id: false,
    versionKey: false,
    timestamps: true,
  },
);

// Preserve existing index: name unique
VolunteerSchema.index({ name: 1 }, { unique: true });

export const VolunteerModel: Model<VolunteerDoc> =
  (models["Volunteer"] as Model<VolunteerDoc>) ??
  model<VolunteerDoc>("Volunteer", VolunteerSchema, "volunteers");
