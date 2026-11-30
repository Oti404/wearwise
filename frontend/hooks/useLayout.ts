import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';

/**
 * Responsive layout. The app is mobile-first: on wide screens it renders in a centred column
 * instead of stretching across the window. Grid-heavy screens (profile, closets, network) get a
 * wider column so they can show more items per row.
 */
export const APP_COLUMN_WIDTH = 480;
export const WIDE_COLUMN_WIDTH = 960;

/** Max width of the column the current screen renders in; provided by the root layout. */
export const ColumnWidthContext = createContext<number>(APP_COLUMN_WIDTH);

export function useLayout() {
  // Reactive: updates on window resize and device rotation, unlike Dimensions.get at module load.
  const { width: windowWidth, height } = useWindowDimensions();
  const maxWidth = useContext(ColumnWidthContext);
  const width = Math.min(windowWidth, maxWidth);

  return {
    /** Width available to the screen's content (the column, not the window). */
    width,
    height,
    windowWidth,
    /** True when the window is wider than the column, i.e. there is empty space at the sides. */
    isColumn: windowWidth > maxWidth,
  };
}

/** Number of grid columns that keeps cards between ~150 and ~240 px wide. */
export function gridColumns(contentWidth: number): number {
  if (contentWidth >= 760) return 4;
  if (contentWidth >= 560) return 3;
  return 2;
}
