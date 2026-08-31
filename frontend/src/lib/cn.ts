// CN = class name, a handy tool for concatenating classes
// The class is set by default on a Component + className in props
// + filters out null, false, and undefined classes
export default function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}