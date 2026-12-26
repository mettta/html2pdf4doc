// * Fonts change the width of the text, so the layout measures the text with
// * its fonts loaded. The browser loads a font only when some text needs it
// * for drawing. A font declared by the page but not needed yet could start
// * to load during the layout, for example for text the layout shows, and
// * the pages counted before it would be wrong. So every font the page
// * declares is loaded before the layout (see docs/developer/RESOURCES.md,
// * "After the limit").
// *
// * A font that still comes during the layout cannot be held in a box like
// * an image: it changes the text that is already laid out. Laying the page
// * out again would need a copy of the page taken before the layout, which
// * is not done yet. So such a font is watched for and reported as a problem
// * of the layout.

// * Loads every font the page declares. Returns a promise for each font.
// * markStatus(face, status) is called with 'error' or 'timeout'.
export function loadAllFonts(fontFaceSet, timeoutMs, withTimeout, markStatus) {
  if (!fontFaceSet) {
    return [];
  }
  return [...fontFaceSet].map((face) => {
    const loaded = face.load().catch(() => markStatus(face, 'error'));
    return withTimeout(loaded, timeoutMs, () => markStatus(face, 'timeout'));
  });
}

// * Starts to watch for the fonts that finish loading from now on. stop()
// * ends the watching and returns these fonts.
// *
// * The event "loadingdone" comes when no font is loading any more, and lists
// * every font loaded since the loading began. That loading may have begun
// * before the watching: a font that did not come within the limit keeps
// * loading, and when it comes, the event lists also the fonts that came
// * in time. So the fonts loaded already when the watching starts are left
// * out.
export function watchFontsDuringLayout(fontFaceSet) {
  const faces = [];
  if (!fontFaceSet) {
    return { stop: () => faces };
  }
  const loadedBefore = new Set([...fontFaceSet].filter((face) => face.status === 'loaded'));
  const onLoaded = (event) => {
    (event.fontfaces || []).forEach((face) => {
      if (!loadedBefore.has(face) && !faces.includes(face)) {
        faces.push(face);
      }
    });
  };
  fontFaceSet.addEventListener('loadingdone', onLoaded);
  return {
    stop: () => {
      fontFaceSet.removeEventListener('loadingdone', onLoaded);
      return faces;
    },
  };
}

// * The name of a font for people: its family, and its weight and style
// * when they are not the usual ones.
export function describeFont(face) {
  const family = String(face.family || '').replace(/^["']|["']$/g, '');
  const variant = [
    face.weight && face.weight !== 'normal' ? face.weight : '',
    face.style && face.style !== 'normal' ? face.style : '',
  ].filter(Boolean).join(' ');
  return variant ? `${family} ${variant}` : family;
}
