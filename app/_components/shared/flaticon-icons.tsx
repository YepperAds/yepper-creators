import type { CSSProperties, HTMLAttributes, JSX } from 'react';

type FlaticonIconProps = Omit<HTMLAttributes<HTMLElement>, 'color'> & {
  color?: string;
  name: string;
  size?: number | string;
  strokeWidth?: number;
};

export type LucideIcon = (props: Omit<FlaticonIconProps, 'name'>) => JSX.Element;

const iconClasses: Record<string, string> = {
  Activity: 'fi-rr-pulse',
  AlertCircle: 'fi-rr-exclamation',
  AlertTriangle: 'fi-rr-triangle-warning',
  AlignJustify: 'fi-rr-align-justify',
  ArrowDownTrayIcon: 'fi-rr-download',
  ArrowLeft: 'fi-rr-arrow-small-left',
  ArrowLeftEndOnRectangleIcon: 'fi-rr-exit',
  ArrowLeftIcon: 'fi-rr-arrow-small-left',
  ArrowPathIcon: 'fi-rr-arrows-repeat',
  ArrowRight: 'fi-rr-arrow-small-right',
  ArrowRightIcon: 'fi-rr-arrow-small-right',
  ArrowUpRightIcon: 'fi-rr-arrow-up-right-from-square',
  ArrowUpTrayIcon: 'fi-rr-upload',
  AtSymbolIcon: 'fi-rr-at',
  BadgeCheck: 'fi-rr-badge-check',
  BanknotesIcon: 'fi-rr-money-bill-wave',
  BarChart2: 'fi-rr-chart-histogram',
  Bars3Icon: 'fi-rr-menu-burger',
  BellIcon: 'fi-rr-bell',
  BookOpen: 'fi-rr-book-open-cover',
  Building2: 'fi-rr-building',
  BuildingStorefrontIcon: 'fi-rr-shop',
  CameraIcon: 'fi-rr-camera',
  ChartBarIcon: 'fi-rr-chart-histogram',
  ChatBubbleLeftIcon: 'fi-rr-comment',
  ChatBubbleLeftRightIcon: 'fi-rr-comments',
  Check: 'fi-rr-check',
  CheckBadgeIcon: 'fi-rr-badge-check',
  CheckCircle: 'fi-rr-check-circle',
  CheckCircle2: 'fi-rr-check-circle',
  CheckCircleIcon: 'fi-rr-check-circle',
  CheckIcon: 'fi-rr-check',
  ChevronDown: 'fi-rr-angle-small-down',
  ChevronDownIcon: 'fi-rr-angle-small-down',
  ChevronLeft: 'fi-rr-angle-small-left',
  ChevronLeftIcon: 'fi-rr-angle-small-left',
  ChevronRight: 'fi-rr-angle-small-right',
  ChevronRightIcon: 'fi-rr-angle-small-right',
  Clock: 'fi-rr-clock',
  Clock3: 'fi-rr-clock',
  Cloud: 'fi-rr-cloud',
  CloudArrowUpIcon: 'fi-rr-cloud-upload',
  Code: 'fi-rr-code-simple',
  Code2: 'fi-rr-code-simple',
  Cog6ToothIcon: 'fi-rr-settings',
  Copy: 'fi-rr-copy',
  CreditCardIcon: 'fi-rr-credit-card',
  CurrencyDollarIcon: 'fi-rr-dollar',
  CursorArrowRaysIcon: 'fi-rr-mouse',
  DollarSign: 'fi-rr-dollar',
  Download: 'fi-rr-download',
  Edit: 'fi-rr-pencil',
  EnvelopeIcon: 'fi-rr-envelope',
  ExclamationCircleIcon: 'fi-rr-exclamation',
  ExclamationTriangleIcon: 'fi-rr-triangle-warning',
  ExternalLink: 'fi-rr-arrow-up-right-from-square',
  Eye: 'fi-rr-eye',
  EyeIcon: 'fi-rr-eye',
  FileCode2: 'fi-rr-file-code',
  FileText: 'fi-rr-file',
  Files: 'fi-rr-copy',
  Film: 'fi-rr-film',
  FilmIcon: 'fi-rr-film',
  FingerPrintIcon: 'fi-rr-fingerprint',
  FireIcon: 'fi-rr-fire-flame-simple',
  FlaskConical: 'fi-rr-flask',
  Folder: 'fi-rr-folder',
  Gift: 'fi-rr-gift',
  Globe: 'fi-rr-globe',
  GlobeAltIcon: 'fi-rr-globe',
  HeartIcon: 'fi-rr-heart',
  History: 'fi-rr-time-past',
  HomeIcon: 'fi-rr-house-blank',
  Info: 'fi-rr-info',
  Layers: 'fi-rr-layers',
  Link: 'fi-rr-link',
  Link2: 'fi-rr-link-alt',
  Link2Icon: 'fi-rr-link-alt',
  LinkIcon: 'fi-rr-link',
  Loader: 'fi-rr-spinner',
  Loader2: 'fi-rr-spinner',
  LoaderCircle: 'fi-rr-spinner',
  LockClosedIcon: 'fi-rr-lock',
  LockKeyhole: 'fi-rr-lock',
  LogOut: 'fi-rr-exit',
  Mail: 'fi-rr-envelope',
  MapPin: 'fi-rr-marker',
  MapPinIcon: 'fi-rr-marker',
  Maximize: 'fi-rr-expand',
  Megaphone: 'fi-rr-megaphone',
  MegaphoneIcon: 'fi-rr-megaphone',
  MagnifyingGlassIcon: 'fi-rr-search',
  Monitor: 'fi-rr-computer',
  Move: 'fi-rr-arrows-alt',
  PaperAirplaneIcon: 'fi-rr-paper-plane',
  Palette: 'fi-rr-palette',
  PanelBottom: 'fi-rr-window-alt',
  PanelLeft: 'fi-rr-sidebar',
  PanelRight: 'fi-rr-sidebar-flip',
  PencilIcon: 'fi-rr-pencil',
  PhotoIcon: 'fi-rr-picture',
  PieChart: 'fi-rr-chart-pie',
  Play: 'fi-rr-play',
  PlayCircleIcon: 'fi-rr-play-circle',
  PlayIcon: 'fi-rr-play',
  Plus: 'fi-rr-plus',
  PlusCircleIcon: 'fi-rr-square-plus',
  PlusIcon: 'fi-rr-plus',
  Power: 'fi-rr-power',
  PowerOff: 'fi-rr-power',
  QuestionMarkCircleIcon: 'fi-rr-question',
  Radio: 'fi-rr-radio',
  RefreshCw: 'fi-rr-refresh',
  RotateCcw: 'fi-rr-rotate-left',
  Save: 'fi-rr-disk',
  Search: 'fi-rr-search',
  ShieldCheckIcon: 'fi-rr-shield-check',
  Sidebar: 'fi-rr-sidebar',
  Smartphone: 'fi-rr-mobile',
  Sparkles: 'fi-rr-sparkles',
  SparklesIcon: 'fi-rr-sparkles',
  Squares2X2Icon: 'fi-rr-apps',
  Tablet: 'fi-rr-tablet',
  Tag: 'fi-rr-tags',
  Trash2: 'fi-rr-trash',
  TrashIcon: 'fi-rr-trash',
  TrendingUp: 'fi-rr-arrow-trend-up',
  Upload: 'fi-rr-upload',
  User: 'fi-rr-user',
  UserCircleIcon: 'fi-rr-circle-user',
  UserGroupIcon: 'fi-rr-users',
  UserIcon: 'fi-rr-user',
  Users: 'fi-rr-users',
  UsersIcon: 'fi-rr-users',
  VideoCameraIcon: 'fi-rr-video-camera',
  Volume2: 'fi-rr-volume',
  VolumeX: 'fi-rr-volume-mute',
  Wallet: 'fi-rr-wallet',
  WifiIcon: 'fi-rr-wifi',
  X: 'fi-rr-cross-small',
  XCircle: 'fi-rr-circle-xmark',
  XIcon: 'fi-rr-cross-small',
  XMarkIcon: 'fi-rr-cross-small',
  YouTube: 'fi-brands-youtube',
  TikTok: 'fi-rr-music',
  Google: 'fi-brands-google',
};

function iconFontSize(className: string | undefined, size: number | string | undefined) {
  if (size !== undefined) return typeof size === 'number' ? `${size}px` : size;
  const width = className?.match(/(?:^|\s)w-(\d+(?:\.\d+)?)(?:\s|$)/)?.[1];
  const height = className?.match(/(?:^|\s)h-(\d+(?:\.\d+)?)(?:\s|$)/)?.[1];
  const dimension = Math.max(Number(width) || 0, Number(height) || 0);
  if (dimension) return `${dimension / 4}rem`;
  const textSize = className?.match(/(?:^|\s)text-(xs|sm|base|lg|[2-9]xl)(?:\s|$)/)?.[1];
  const textSizes: Record<string, string> = {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '1rem',
    lg: '1.125rem',
    '2xl': '1.5rem',
    '3xl': '1.875rem',
    '4xl': '2.25rem',
    '5xl': '3rem',
    '6xl': '3.75rem',
    '7xl': '4.5rem',
    '8xl': '6rem',
    '9xl': '8rem',
  };
  return textSize ? textSizes[textSize] : undefined;
}

export function FlaticonIcon({
  className,
  color,
  name,
  size,
  strokeWidth: _strokeWidth,
  style,
  ...attributes
}: FlaticonIconProps) {
  const iconClass = iconClasses[name] ?? 'fi-rr-question';
  const fontSize = iconFontSize(className, size);
  void _strokeWidth;
  const iconStyle: CSSProperties = {
    ...(fontSize ? { fontSize } : {}),
    ...(color ? { color } : {}),
    ...style,
  };

  return (
    <i
      {...attributes}
      aria-hidden={attributes['aria-hidden'] ?? (!attributes['aria-label'] && !attributes.title)}
      className={`fi inline-flex shrink-0 align-middle leading-none ${iconClass} ${className ?? ''}`}
      style={iconStyle}
    />
  );
}

function icon(name: string): LucideIcon {
  return function MappedFlaticonIcon(props) {
    return <FlaticonIcon {...props} name={name} />;
  };
}

export const Activity = icon('Activity');
export const AlertCircle = icon('AlertCircle');
export const AlertTriangle = icon('AlertTriangle');
export const AlignJustify = icon('AlignJustify');
export const ArrowDownTrayIcon = icon('ArrowDownTrayIcon');
export const ArrowLeft = icon('ArrowLeft');
export const ArrowLeftEndOnRectangleIcon = icon('ArrowLeftEndOnRectangleIcon');
export const ArrowLeftIcon = icon('ArrowLeftIcon');
export const ArrowPathIcon = icon('ArrowPathIcon');
export const ArrowRight = icon('ArrowRight');
export const ArrowRightIcon = icon('ArrowRightIcon');
export const ArrowUpRightIcon = icon('ArrowUpRightIcon');
export const ArrowUpTrayIcon = icon('ArrowUpTrayIcon');
export const AtSymbolIcon = icon('AtSymbolIcon');
export const BadgeCheck = icon('BadgeCheck');
export const BanknotesIcon = icon('BanknotesIcon');
export const BarChart2 = icon('BarChart2');
export const Bars3Icon = icon('Bars3Icon');
export const BellIcon = icon('BellIcon');
export const BookOpen = icon('BookOpen');
export const Building2 = icon('Building2');
export const BuildingStorefrontIcon = icon('BuildingStorefrontIcon');
export const CameraIcon = icon('CameraIcon');
export const ChartBarIcon = icon('ChartBarIcon');
export const ChatBubbleLeftIcon = icon('ChatBubbleLeftIcon');
export const ChatBubbleLeftRightIcon = icon('ChatBubbleLeftRightIcon');
export const Check = icon('Check');
export const CheckBadgeIcon = icon('CheckBadgeIcon');
export const CheckCircle = icon('CheckCircle');
export const CheckCircle2 = icon('CheckCircle2');
export const CheckCircleIcon = icon('CheckCircleIcon');
export const CheckIcon = icon('CheckIcon');
export const ChevronDown = icon('ChevronDown');
export const ChevronDownIcon = icon('ChevronDownIcon');
export const ChevronLeft = icon('ChevronLeft');
export const ChevronLeftIcon = icon('ChevronLeftIcon');
export const ChevronRight = icon('ChevronRight');
export const ChevronRightIcon = icon('ChevronRightIcon');
export const ChatIcon = icon('ChatBubbleLeftIcon');
export const Clock = icon('Clock');
export const Clock3 = icon('Clock3');
export const Cloud = icon('Cloud');
export const CloudArrowUpIcon = icon('CloudArrowUpIcon');
export const Code = icon('Code');
export const Code2 = icon('Code2');
export const Cog6ToothIcon = icon('Cog6ToothIcon');
export const Copy = icon('Copy');
export const CreditCardIcon = icon('CreditCardIcon');
export const CurrencyDollarIcon = icon('CurrencyDollarIcon');
export const CursorArrowRaysIcon = icon('CursorArrowRaysIcon');
export const DollarSign = icon('DollarSign');
export const Download = icon('Download');
export const Edit = icon('Edit');
export const EnvelopeIcon = icon('EnvelopeIcon');
export const ExclamationCircleIcon = icon('ExclamationCircleIcon');
export const ExclamationTriangleIcon = icon('ExclamationTriangleIcon');
export const ExternalLink = icon('ExternalLink');
export const Eye = icon('Eye');
export const EyeIcon = icon('EyeIcon');
export const FileCode2 = icon('FileCode2');
export const FileText = icon('FileText');
export const Files = icon('Files');
export const Film = icon('Film');
export const FilmIcon = icon('FilmIcon');
export const FingerPrintIcon = icon('FingerPrintIcon');
export const FireIcon = icon('FireIcon');
export const FlaskConical = icon('FlaskConical');
export const Folder = icon('Folder');
export const Gift = icon('Gift');
export const Globe = icon('Globe');
export const GlobeAltIcon = icon('GlobeAltIcon');
export const Google = icon('Google');
export const HeartIcon = icon('HeartIcon');
export const History = icon('History');
export const HomeIcon = icon('HomeIcon');
export const Info = icon('Info');
export const Layers = icon('Layers');
export const Link = icon('Link');
export const Link2 = icon('Link2');
export const Link2Icon = icon('Link2Icon');
export const LinkIcon = icon('LinkIcon');
export const Loader = icon('Loader');
export const Loader2 = icon('Loader2');
export const LoaderCircle = icon('LoaderCircle');
export const LockClosedIcon = icon('LockClosedIcon');
export const LockKeyhole = icon('LockKeyhole');
export const LogOut = icon('LogOut');
export const Mail = icon('Mail');
export const MapPin = icon('MapPin');
export const MapPinIcon = icon('MapPinIcon');
export const Maximize = icon('Maximize');
export const Megaphone = icon('Megaphone');
export const MegaphoneIcon = icon('MegaphoneIcon');
export const MessageIcon = icon('ChatBubbleLeftIcon');
export const MagnifyingGlassIcon = icon('MagnifyingGlassIcon');
export const Monitor = icon('Monitor');
export const Move = icon('Move');
export const PaperAirplaneIcon = icon('PaperAirplaneIcon');
export const Palette = icon('Palette');
export const PanelBottom = icon('PanelBottom');
export const PanelLeft = icon('PanelLeft');
export const PanelRight = icon('PanelRight');
export const PencilIcon = icon('PencilIcon');
export const PhotoIcon = icon('PhotoIcon');
export const PieChart = icon('PieChart');
export const Play = icon('Play');
export const PlayCircleIcon = icon('PlayCircleIcon');
export const PlayIcon = icon('PlayIcon');
export const Plus = icon('Plus');
export const PlusCircleIcon = icon('PlusCircleIcon');
export const PlusIcon = icon('PlusIcon');
export const Power = icon('Power');
export const PowerOff = icon('PowerOff');
export const QuestionMarkCircleIcon = icon('QuestionMarkCircleIcon');
export const Radio = icon('Radio');
export const RefreshCw = icon('RefreshCw');
export const RotateCcw = icon('RotateCcw');
export const Save = icon('Save');
export const Search = icon('Search');
export const ShieldCheckIcon = icon('ShieldCheckIcon');
export const Sidebar = icon('Sidebar');
export const Smartphone = icon('Smartphone');
export const Sparkles = icon('Sparkles');
export const SparklesIcon = icon('SparklesIcon');
export const Squares2X2Icon = icon('Squares2X2Icon');
export const Tablet = icon('Tablet');
export const Tag = icon('Tag');
export const Trash2 = icon('Trash2');
export const TrashIcon = icon('TrashIcon');
export const TrendingUp = icon('TrendingUp');
export const Upload = icon('Upload');
export const User = icon('User');
export const UserCircleIcon = icon('UserCircleIcon');
export const UserGroupIcon = icon('UserGroupIcon');
export const UserIcon = icon('UserIcon');
export const Users = icon('Users');
export const UsersIcon = icon('UsersIcon');
export const VideoCameraIcon = icon('VideoCameraIcon');
export const Volume2 = icon('Volume2');
export const VolumeX = icon('VolumeX');
export const Wallet = icon('Wallet');
export const WifiIcon = icon('WifiIcon');
export const X = icon('X');
export const XCircle = icon('XCircle');
export const XIcon = icon('XIcon');
export const XMarkIcon = icon('XMarkIcon');
export const YouTube = icon('YouTube');
export const TikTok = icon('TikTok');
export const MenuIcon = icon('Bars3Icon');
export const Message = icon('ChatBubbleLeftIcon');
