import {useToast} from '@astryxdesign/core/Toast';

// Copies text and says so. A browser can refuse the clipboard, or not have one: then it says how to copy by hand.
// `said` is the text of the toast, or a function for a button that shows "Copied" itself.
export function useCopy() {
  const toast = useToast();
  return (text, said = 'Copied') => {
    const done = () => (typeof said === 'function' ? said() : toast({body: said, autoHideDuration: 2000, uniqueID: 'copied'}));
    const bad = () => toast({body: 'Could not copy. Select the text and press Ctrl or ⌘ + C.', type: 'error', isAutoHide: true, autoHideDuration: 5000, uniqueID: 'copied'});
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, bad); else bad();
  };
}
