import SnapService from '@/system/services/SnapService';
import { TASKBAR_HEIGHT } from '@/system/config/window';

export default function getSnapLayoutPicker(app, state, dispatch) {
  const openApps = state?.openApps;
  if (
    !openApps?.some((window) => window.id === app.id) ||
    app.groupId ||
    app.component === 'tab-manager'
  )
    return null;

  const candidates = openApps.filter(
    (other) =>
      other.id !== app.id &&
      !other.groupId &&
      other.component !== 'tab-manager',
  );
  return {
    candidates,
    onSnap(side, companionId) {
      if (!['left', 'right'].includes(side)) return;
      const placement = (id, region) => ({
        id,
        bounds: SnapService.getLayout(region, {
          taskbarHeight: TASKBAR_HEIGHT,
        }),
      });
      const windows = [placement(app.id, side)];
      if (candidates.some((candidate) => candidate.id === companionId)) {
        windows.push(
          placement(companionId, side === 'left' ? 'right' : 'left'),
        );
      }
      dispatch({ type: 'PLACE_WINDOWS', payload: windows });
    },
  };
}
