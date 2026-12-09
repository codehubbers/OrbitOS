import mongoose from 'mongoose';
import {
  DEFAULT_EVENT_COLOR,
  EVENT_COLORS,
  REMINDER_MAX_MINUTES,
  TITLE_MAX_LENGTH,
} from '../lib/calendarEvents';

// A calendar event (#87). Dates are stored as UTC Date values; the Calendar
// app shows them in the viewer's local time zone.
const EventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: TITLE_MAX_LENGTH,
    },
    start: { type: Date, required: true },
    end: {
      type: Date,
      required: true,
      validate: {
        validator(value) {
          // `this` is the document on save; on query updates it is not, so
          // the API also checks the order before writing.
          const start = this?.start;
          return !(start instanceof Date) || value >= start;
        },
        message: 'end must not be before start',
      },
    },
    allDay: { type: Boolean, default: false },
    color: { type: String, enum: EVENT_COLORS, default: DEFAULT_EVENT_COLOR },
    // Minutes before start; null means no reminder.
    reminder: {
      type: Number,
      default: null,
      min: 0,
      max: REMINDER_MAX_MINUTES,
      validate: {
        validator: (value) => value === null || Number.isInteger(value),
        message: 'reminder must be whole minutes',
      },
    },
  },
  { timestamps: true },
);

// Range queries ("this month's events for this user").
EventSchema.index({ userId: 1, start: 1 });

export default mongoose.models.Event || mongoose.model('Event', EventSchema);
