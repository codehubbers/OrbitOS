export const nordTheme = {
  id: 'nord',
  name: 'Nord',
  isDark: true,

  desktop: 'bg-gradient-to-br from-[#2e3440] to-[#434c5e]',

  taskbar: 'bg-[#2e3440]/90 border-t border-[#4c566a]',

  window: {
    bg: 'bg-[#3b4252]',
    border: 'border-[#4c566a]',
    header: 'bg-[#2e3440] border-b border-[#4c566a]',
    text: 'text-[#eceff4]',
    content: 'text-[#eceff4] bg-[#3b4252]',
    scrollbar: 'custom-scrollbar-dark',
  },

  startMenu: 'bg-[#2e3440] border border-[#4c566a]',

  glass: 'bg-[#3b4252]/60 backdrop-blur-sm border border-[#4c566a]/50',

  text: {
    primary: 'text-[#eceff4]',
    secondary: 'text-[#d8dee9]',
    window: 'text-[#eceff4]',
    startMenu: 'text-[#eceff4]',
  },

  app: {
    bg: 'bg-[#3b4252]',
    text: 'text-[#eceff4]',

    input: 'bg-[#2e3440] border-[#4c566a] text-[#eceff4] placeholder-[#81a1c1]',

    button: 'bg-[#434c5e] hover:bg-[#4c566a] text-[#eceff4]',

    table: 'bg-[#3b4252] border-[#4c566a]',
    tableHeader: 'bg-[#2e3440] text-[#eceff4]',
    tableCell: 'bg-[#3b4252] text-[#eceff4] border-[#4c566a]',

    toolbar: 'bg-[#2e3440] border-b border-[#4c566a]',

    toolbarButton: 'text-[#d8dee9] hover:text-[#eceff4] hover:bg-[#434c5e]',

    paper_bg: 'bg-[#3b4252]',
    badge: 'bg-[#434c5e] text-[#eceff4]',
    button_subtle_hover: 'hover:bg-[#434c5e]',
    text_subtle: 'text-[#81a1c1]',

    dropdown_bg: 'bg-[#2e3440]/95 backdrop-blur-md border border-[#4c566a]',

    dropdown_item_hover: 'hover:bg-[#5e81ac] hover:text-[#eceff4]',
    dropdown_item_focus: 'focus:bg-[#5e81ac] focus:text-[#eceff4]',

    toolbar_button_active: 'bg-[#5e81ac] text-[#eceff4]',
  },

  calculator: {
    bg: 'bg-gradient-to-br from-[#3b4252] to-[#2e3440]',

    display:
      'bg-[#2e3440]/90 backdrop-blur-xl border border-[#4c566a]/70 shadow-2xl',

    displayText: 'text-[#eceff4]',
    displaySubtext: 'text-[#81a1c1]',

    numberButton:
      'bg-[#434c5e]/80 hover:bg-[#4c566a] active:bg-[#3b4252] text-[#eceff4] border border-[#4c566a] backdrop-blur-sm shadow-lg hover:shadow-xl',

    operatorButton:
      'bg-[#5e81ac] hover:bg-[#81a1c1] active:bg-[#4c566a] text-[#eceff4] font-bold shadow-lg hover:shadow-xl border-0',

    equalsButton:
      'bg-[#a3be8c] hover:bg-[#8fbcbb] active:bg-[#88c0d0] text-[#2e3440] font-bold shadow-lg hover:shadow-xl border-0',

    functionButton:
      'bg-[#4c566a]/70 hover:bg-[#434c5e] active:bg-[#3b4252] text-[#d8dee9] border border-[#4c566a] backdrop-blur-sm',

    memoryButton:
      'bg-[#b48ead]/20 hover:bg-[#b48ead]/30 active:bg-[#b48ead]/40 text-[#b48ead] border border-[#b48ead]/30 backdrop-blur-sm',

    historyPanel: 'bg-[#2e3440]/95 border border-[#4c566a] shadow-xl',

    historyTitle: 'text-[#eceff4]',

    historyMuted: 'text-[#81a1c1]',

    historyItem:
      'bg-[#3b4252]/80 border border-[#4c566a] hover:bg-[#434c5e] text-[#eceff4]',

    historyItemHoverText: 'group-hover:text-[#eceff4]',

    historyResult: 'text-[#88c0d0]',

    historyAction: 'text-[#81a1c1] hover:bg-[#bf616a]/20 hover:text-[#bf616a]',

    historyToggle:
      'bg-[#3b4252]/80 border border-[#4c566a] text-[#d8dee9] hover:bg-[#434c5e]',
  },

  notification: 'bg-[#2e3440] text-[#eceff4] border border-[#4c566a]',
};
