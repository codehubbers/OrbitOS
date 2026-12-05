import mongoose from 'mongoose';
import { LIST_NAME_MAX_LENGTH } from '../lib/tasks';

// A user's own To-Do list (#92). The Inbox is not stored: it is the tasks
// whose listId is null.
const TaskListSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: LIST_NAME_MAX_LENGTH,
    },
  },
  { timestamps: true },
);

export default mongoose.models.TaskList ||
  mongoose.model('TaskList', TaskListSchema);
