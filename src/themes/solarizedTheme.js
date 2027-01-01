export const solarizedTheme = {
  id: 'solarized',
  name: 'Solarized Light',
  isDark: false,

  desktop: 'bg-gradient-to-br from-[#eee8d5] to-[#fdf6e3]',

  taskbar: 'bg-[#eee8d5]/90 border-t border-[#93a1a1]/50',

  window: {
    bg: 'bg-[#fdf6e3]',
    border: 'border-[#93a1a1]/50',
    header: 'bg-[#eee8d5] border-b border-[#93a1a1]/50',
    text: 'text-[#536a72]',
    content: 'text-[#536a72] bg-[#fdf6e3]',
    scrollbar: 'custom-scrollbar-light',
  },

  startMenu: 'bg-[#fdf6e3] border border-[#93a1a1]/50',

  glass: 'bg-[#eee8d5]/60 backdrop-blur-sm border border-[#93a1a1]/30',

  text: {
    primary: 'text-[#073642]',
    secondary: 'text-[#536a72]',
    window: 'text-[#536a72]',
    startMenu: 'text-[#073642]',
  },

  app: {
    bg: 'bg-[#fdf6e3]',
    text: 'text-[#536a72]',

    input:
      'bg-[#fdf6e3] border-[#93a1a1]/60 text-[#536a72] placeholder-[#536a72]',

    button: 'bg-[#eee8d5] hover:bg-[#e4ddc8] text-[#536a72]',

    table: 'bg-[#fdf6e3] border-[#93a1a1]/50',
    tableHeader: 'bg-[#eee8d5] text-[#073642]',
    tableCell: 'bg-[#fdf6e3] text-[#536a72] border-[#93a1a1]/40',

    toolbar: 'bg-[#eee8d5] border-b border-[#93a1a1]/50',

    toolbarButton: 'text-[#536a72] hover:text-[#073642] hover:bg-[#e4ddc8]',

    paper_bg: 'bg-[#fdf6e3]',
    badge: 'bg-[#eee8d5] text-[#536a72]',
    button_subtle_hover: 'hover:bg-[#eee8d5]',
    text_subtle: 'text-[#536a72]',

    dropdown_bg: 'bg-[#fdf6e3]/95 backdrop-blur-md border border-[#93a1a1]/50',

    dropdown_item_hover: 'hover:bg-[#268bd2] hover:text-[#fdf6e3]',
    dropdown_item_focus: 'focus:bg-[#268bd2] focus:text-[#fdf6e3]',

    toolbar_button_active: 'bg-[#b3dce8] text-[#075985]',
  },

  calculator: {
    bg: 'bg-gradient-to-br from-[#fdf6e3] to-[#eee8d5]',

    display:
      'bg-[#fdf6e3]/90 backdrop-blur-xl border border-[#93a1a1]/40 shadow-2xl',

    displayText: 'text-[#073642]',
    displaySubtext: 'text-[#536a72]',

    numberButton:
      'bg-[#fdf6e3]/80 hover:bg-[#eee8d5] active:bg-[#e4ddc8] text-[#536a72] border border-[#93a1a1]/40 backdrop-blur-sm shadow-lg hover:shadow-xl',

    operatorButton:
      'bg-[#268bd2] hover:bg-[#1e78b8] active:bg-[#17679e] text-white font-bold shadow-lg hover:shadow-xl border-0',

    equalsButton:
      'bg-[#cb4b16] hover:bg-[#b44313] active:bg-[#9f3b11] text-white font-bold shadow-lg hover:shadow-xl border-0',

    functionButton:
      'bg-[#eee8d5]/80 hover:bg-[#e4ddc8] active:bg-[#d8d1bd] text-[#536a72] border border-[#93a1a1]/40 backdrop-blur-sm',

    memoryButton:
      'bg-[#d6c9e8]/70 hover:bg-[#c9b8df] active:bg-[#b9a5d4] text-[#6c71c4] border border-[#6c71c4]/20 backdrop-blur-sm',

    historyPanel: 'bg-[#fdf6e3]/95 border border-[#93a1a1]/50 shadow-xl',

    historyTitle: 'text-[#073642]',

    historyMuted: 'text-[#536a72]',

    historyItem:
      'bg-[#fdf6e3]/80 border border-[#93a1a1]/40 hover:bg-[#eee8d5] text-[#536a72]',

    historyItemHoverText: 'group-hover:text-[#073642]',

    historyResult: 'text-[#268bd2]',

    historyAction: 'text-[#536a72] hover:bg-[#fbe5df] hover:text-[#dc322f]',

    historyToggle:
      'bg-[#fdf6e3]/80 border border-[#93a1a1]/40 text-[#536a72] hover:bg-[#eee8d5]',
  },

  notification: 'bg-[#fdf6e3] text-[#536a72] border border-[#93a1a1]/50',
};
