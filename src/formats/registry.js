// Format metadata and dependency-free detection. Each format registers here, in
// its guide, its examples, its editor mode and its tests together. Until other
// formats arrive, everything is Tasklines: any Markdown checklist is a valid one.
export const FORMATS = Object.freeze([
  { id: 'tasklines', label: 'Tasklines', extensions: ['md'], mime: 'text/markdown' },
]);
export const FORMAT_IDS = Object.freeze(['auto', ...FORMATS.map(format => format.id)]);
export const detect = () => 'tasklines';
export const resolveFormat = (format, src) => format === 'auto' ? detect(src) : format;
export const formatOf = (format, src) => FORMATS.find(item => item.id === resolveFormat(format, src));
export const formatLabel = id => FORMATS.find(format => format.id === id)?.label ?? id;
