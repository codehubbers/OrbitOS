export const draculaTheme = {
  id: 'dracula',
  name: 'Dracula',

  desktop: 'bg-gradient-to-br from-[#282a36] via-[#343746] to-[#44475a]',

  taskbar: 'bg-[#282a36]/90 backdrop-blur-lg border-t border-[#6272a4]',

  window: {
    bg: 'bg-[#282a36]',
    border: 'border-[#6272a4]',
    header: 'bg-[#343746] border-b border-[#6272a4]',
    text: 'text-[#f8f8f2]',
    content: 'text-[#f8f8f2] bg-[#282a36]',
    scrollbar: 'custom-scrollbar-dark',
  },

  startMenu: 'bg-[#282a36] border border-[#6272a4]',

  glass: 'bg-[#282a36]/70 backdrop-blur-sm border border-[#6272a4]',

  text: {
    primary: 'text-[#f8f8f2]',
    secondary: 'text-[#c7c7d1]',
    window: 'text-[#f8f8f2]',
    startMenu: 'text-[#f8f8f2]',
  },

  app: {
    bg: 'bg-[#282a36]',
    text: 'text-[#f8f8f2]',

    input: 'bg-[#1e1f29] border-[#6272a4] text-[#f8f8f2] placeholder-[#b9b9c5]',

    button:
      'bg-[#44475a] hover:bg-[#6272a4] text-[#f8f8f2] border border-[#6272a4]',

    table: 'bg-[#282a36] border-[#6272a4]',
    tableHeader: 'bg-[#343746] text-[#f8f8f2]',
    tableCell: 'bg-[#282a36] text-[#f8f8f2] border-[#6272a4]',

    toolbar: 'bg-[#343746] border-b border-[#6272a4]',

    toolbarButton: 'text-[#d6d6e0] hover:text-[#f8f8f2] hover:bg-[#44475a]',

    paper_bg: 'bg-[#282a36]',
    badge: 'bg-[#6272a4] text-[#f8f8f2]',
    button_subtle_hover: 'hover:bg-[#44475a]',
    text_subtle: 'text-[#b9b9c5]',

    dropdown_bg: 'bg-[#282a36]/95 backdrop-blur-md border border-[#6272a4]',

    dropdown_item_hover: 'hover:bg-[#bd93f9] hover:text-[#282a36]',

    toolbar_button_active: 'bg-[#bd93f9] text-[#282a36]',
  },

  calculator: {
    bg: 'bg-gradient-to-br from-[#282a36] to-[#343746]',

    display:
      'bg-[#1e1f29]/80 backdrop-blur-xl border border-[#6272a4] shadow-2xl',

    displayText: 'text-[#f8f8f2]',
    displaySubtext: 'text-[#b9b9c5]',

    numberButton:
      'bg-[#44475a] hover:bg-[#6272a4] active:bg-[#343746] text-[#f8f8f2] border border-[#6272a4] backdrop-blur-sm shadow-lg hover:shadow-xl',

    operatorButton:
      'bg-[#bd93f9] hover:bg-[#d5b6ff] active:bg-[#9f75dc] text-[#282a36] font-bold shadow-lg hover:shadow-xl border-0',

    equalsButton:
      'bg-[#ff79c6] hover:bg-[#ff92d2] active:bg-[#dc5aa6] text-[#282a36] font-bold shadow-lg hover:shadow-xl border-0',

    functionButton:
      'bg-[#6272a4] hover:bg-[#7283b6] active:bg-[#515f90] text-[#f8f8f2] border border-[#7283b6] backdrop-blur-sm',

    memoryButton:
      'bg-[#8be9fd]/20 hover:bg-[#8be9fd]/35 active:bg-[#8be9fd]/50 text-[#8be9fd] border border-[#8be9fd]/45 backdrop-blur-sm',

    historyPanel: 'bg-[#1e1f29]/95 border border-[#6272a4] shadow-xl',
    historyTitle: 'text-[#f8f8f2]',
    historyMuted: 'text-[#b9b9c5]',
    historyItem:
      'bg-[#282a36] border border-[#6272a4] hover:bg-[#343746] text-[#f8f8f2]',
    historyItemHoverText: 'group-hover:text-[#f8f8f2]',
    historyResult: 'text-[#50fa7b]',
    historyAction: 'text-[#b9b9c5] hover:bg-[#44475a] hover:text-[#ff79c6]',
    historyToggle:
      'bg-[#343746] border border-[#6272a4] text-[#f8f8f2] hover:bg-[#44475a]',
  },

  notification: 'bg-[#282a36] text-[#f8f8f2] border border-[#6272a4]',
};
