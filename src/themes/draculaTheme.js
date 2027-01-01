export const draculaTheme = {
  id: 'dracula',
  name: 'Dracula',
  isDark: true,

  desktop: 'bg-gradient-to-br from-[#282a36] to-[#44475a]',

  taskbar: 'bg-[#282a36]/90 border-t border-[#44475a]',

  window: {
    bg: 'bg-[#282a36]',
    border: 'border-[#44475a]',
    header: 'bg-[#21222c] border-b border-[#44475a]',
    text: 'text-[#f8f8f2]',
    content: 'text-[#f8f8f2] bg-[#282a36]',
    scrollbar: 'custom-scrollbar-dark',
  },

  startMenu: 'bg-[#282a36] border border-[#44475a]',

  glass: 'bg-[#44475a]/50 backdrop-blur-sm border border-[#6272a4]/30',

  text: {
    primary: 'text-[#f8f8f2]',
    secondary: 'text-[#bdc0cc]',
    window: 'text-[#f8f8f2]',
    startMenu: 'text-[#f8f8f2]',
  },

  app: {
    bg: 'bg-[#282a36]',
    text: 'text-[#f8f8f2]',

    input: 'bg-[#21222c] border-[#44475a] text-[#f8f8f2] placeholder-[#8b9acb]',

    button: 'bg-[#44475a] hover:bg-[#6272a4] text-[#f8f8f2]',

    table: 'bg-[#282a36] border-[#44475a]',
    tableHeader: 'bg-[#21222c] text-[#f8f8f2]',
    tableCell: 'bg-[#282a36] text-[#f8f8f2] border-[#44475a]',

    toolbar: 'bg-[#21222c] border-b border-[#44475a]',

    toolbarButton: 'text-[#bdc0cc] hover:text-[#f8f8f2] hover:bg-[#44475a]',

    paper_bg: 'bg-[#282a36]',
    badge: 'bg-[#44475a] text-[#f8f8f2]',
    button_subtle_hover: 'hover:bg-[#44475a]',
    text_subtle: 'text-[#8b9acb]',

    dropdown_bg: 'bg-[#282a36]/95 backdrop-blur-md border border-[#44475a]',

    dropdown_item_hover: 'hover:bg-[#bd93f9] hover:text-[#282a36]',
    dropdown_item_focus: 'focus:bg-[#bd93f9] focus:text-[#282a36]',

    toolbar_button_active: 'bg-[#44475a] text-[#8be9fd]',
  },

  calculator: {
    bg: 'bg-gradient-to-br from-[#282a36] to-[#21222c]',

    display:
      'bg-[#21222c]/90 backdrop-blur-xl border border-[#44475a]/70 shadow-2xl',

    displayText: 'text-[#f8f8f2]',
    displaySubtext: 'text-[#8b9acb]',

    numberButton:
      'bg-[#44475a]/80 hover:bg-[#6272a4] active:bg-[#383a4a] text-[#f8f8f2] border border-[#6272a4]/40 backdrop-blur-sm shadow-lg hover:shadow-xl',

    operatorButton:
      'bg-[#bd93f9] hover:bg-[#a879e8] active:bg-[#9564d4] text-[#282a36] font-bold shadow-lg hover:shadow-xl border-0',

    equalsButton:
      'bg-[#ff79c6] hover:bg-[#f45eae] active:bg-[#dc4b9b] text-[#282a36] font-bold shadow-lg hover:shadow-xl border-0',

    functionButton:
      'bg-[#44475a]/70 hover:bg-[#6272a4]/50 active:bg-[#383a4a] text-[#f8f8f2] border border-[#6272a4]/30 backdrop-blur-sm',

    memoryButton:
      'bg-[#8be9fd]/15 hover:bg-[#8be9fd]/25 active:bg-[#8be9fd]/35 text-[#8be9fd] border border-[#8be9fd]/30 backdrop-blur-sm',

    historyPanel: 'bg-[#21222c]/95 border border-[#44475a] shadow-xl',

    historyTitle: 'text-[#f8f8f2]',

    historyMuted: 'text-[#8b9acb]',

    historyItem:
      'bg-[#282a36]/80 border border-[#44475a] hover:bg-[#44475a] text-[#f8f8f2]',

    historyItemHoverText: 'group-hover:text-[#f8f8f2]',

    historyResult: 'text-[#8be9fd]',

    historyAction: 'text-[#8b9acb] hover:bg-[#ff5555]/15 hover:text-[#ff5555]',

    historyToggle:
      'bg-[#282a36]/80 border border-[#44475a] text-[#bdc0cc] hover:bg-[#44475a]',
  },

  notification: 'bg-[#282a36] text-[#f8f8f2] border border-[#44475a]',
};
