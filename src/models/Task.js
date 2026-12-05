import mongoose from 'mongoose';
import {
  NOTES_MAX_LENGTH,
  PRIORITY_MAX,
  REMINDER_MAX_MINUTES,
  TITLE_MAX_LENGTH,
} from '../lib/tasks';

const wholeNumber = (field) => ({
  validator: (value) => value === null || Number.isInteger(value),
  message: `${field} must be a whole number`,
});

// A To-Do task (#92). listId null means the Inbox; `order` is the position
// inside its list, set by PUT /api/tasks/order.
const TaskSchema = new mongoose.Schema(
  {
    // Indexed through the compound index below, which starts with userId.
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    listId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TaskList',
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: TITLE_MAX_LENGTH,
    },
    notes: { type: String, default: '', maxlength: NOTES_MAX_LENGTH },
    done: { type: Boolean, default: false },
    // Stored as UTC; allDay means only the date part matters.
    dueDate: { type: Date, default: null },
    allDay: { type: Boolean, default: true },
    // Minutes before dueDate; null means no reminder.
    reminder: {
      type: Number,
      default: null,
      min: 0,
      max: REMINDER_MAX_MINUTES,
      validate: wholeNumber('reminder'),
    },
    priority: {
      type: Number,
      default: 0,
      min: 0,
      max: PRIORITY_MAX,
      validate: wholeNumber('priority'),
    },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// "This user's tasks in this list, in order."
TaskSchema.index({ userId: 1, listId: 1, order: 1 });

export default mongoose.models.Task || mongoose.model('Task', TaskSchema);
