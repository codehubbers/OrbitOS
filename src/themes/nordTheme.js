export const nordTheme = {
  id: 'nord',
  name: 'Nord',

  desktop: 'bg-gradient-to-br from-[#2e3440] via-[#3b4252] to-[#434c5e]',

  taskbar: 'bg-[#2e3440]/90 backdrop-blur-lg border-t border-[#4c566a]',

  window: {
    bg: 'bg-[#3b4252]',
    border: 'border-[#4c566a]',
    header: 'bg-[#434c5e] border-b border-[#4c566a]',
    text: 'text-[#eceff4]',
    content: 'text-[#eceff4] bg-[#3b4252]',
    scrollbar: 'custom-scrollbar-dark',
  },

  startMenu: 'bg-[#3b4252] border border-[#4c566a]',

  glass: 'bg-[#3b4252]/70 backdrop-blur-sm border border-[#4c566a]',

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

    button:
      'bg-[#434c5e] hover:bg-[#4c566a] text-[#eceff4] border border-[#4c566a]',

    table: 'bg-[#3b4252] border-[#4c566a]',
    tableHeader: 'bg-[#434c5e] text-[#eceff4]',
    tableCell: 'bg-[#3b4252] text-[#eceff4] border-[#4c566a]',

    toolbar: 'bg-[#434c5e] border-b border-[#4c566a]',

    toolbarButton: 'text-[#d8dee9] hover:text-[#eceff4] hover:bg-[#4c566a]',

    paper_bg: 'bg-[#3b4252]',
    badge: 'bg-[#4c566a] text-[#eceff4]',
    button_subtle_hover: 'hover:bg-[#434c5e]',
    text_subtle: 'text-[#d8dee9]',

    dropdown_bg: 'bg-[#3b4252]/95 backdrop-blur-md border border-[#4c566a]',

    dropdown_item_hover: 'hover:bg-[#5e81ac] hover:text-white',

    toolbar_button_active: 'bg-[#88c0d0] text-[#2e3440]',
  },

  calculator: {
    bg: 'bg-gradient-to-br from-[#2e3440] to-[#3b4252]',

    display:
      'bg-[#2e3440]/80 backdrop-blur-xl border border-[#4c566a] shadow-2xl',

    displayText: 'text-[#eceff4]',
    displaySubtext: 'text-[#d8dee9]',

    numberButton:
      'bg-[#434c5e] hover:bg-[#4c566a] active:bg-[#2e3440] text-[#eceff4] border border-[#4c566a] backdrop-blur-sm shadow-lg hover:shadow-xl',

    operatorButton:
      'bg-[#5e81ac] hover:bg-[#81a1c1] active:bg-[#4c6a91] text-white font-bold shadow-lg hover:shadow-xl border-0',

    equalsButton:
      'bg-[#d08770] hover:bg-[#bf7461] active:bg-[#b46a58] text-white font-bold shadow-lg hover:shadow-xl border-0',

    functionButton:
      'bg-[#4c566a] hover:bg-[#5b667b] active:bg-[#434c5e] text-[#eceff4] border border-[#5b667b] backdrop-blur-sm',

    memoryButton:
      'bg-[#b48ead]/25 hover:bg-[#b48ead]/40 active:bg-[#b48ead]/55 text-[#e5c6df] border border-[#b48ead]/50 backdrop-blur-sm',

    historyPanel: 'bg-[#2e3440]/95 border border-[#4c566a] shadow-xl',
    historyTitle: 'text-[#eceff4]',
    historyMuted: 'text-[#d8dee9]',
    historyItem:
      'bg-[#3b4252] border border-[#4c566a] hover:bg-[#434c5e] text-[#eceff4]',
    historyItemHoverText: 'group-hover:text-[#eceff4]',
    historyResult: 'text-[#88c0d0]',
    historyAction: 'text-[#d8dee9] hover:bg-[#4c566a] hover:text-[#eceff4]',
    historyToggle:
      'bg-[#434c5e] border border-[#4c566a] text-[#eceff4] hover:bg-[#4c566a]',
  },

  notification: 'bg-[#3b4252] text-[#eceff4] border border-[#4c566a]',
};
