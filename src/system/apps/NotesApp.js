import App from './App';
const notesApp = new App({
  id: 'notes',
  name: 'Notes',
  icon: '/icons/apps/notes.svg',
  component: 'notes', // This MUST match the key in appComponents
});

export default notesApp;
