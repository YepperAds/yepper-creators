// App-wide icon set: Phosphor Icons (https://phosphoricons.com).
//
// Every icon name the app imports from here (a legacy mix of Heroicons- and
// Lucide-style names) maps to a Phosphor icon. Phosphor draws on one 256-unit
// grid with consistent corners and weights, and ships real brand logos
// (YouTube, TikTok, WhatsApp, Instagram). Icons default to the "regular"
// weight; pass weight="bold" | "fill" | "duotone" for emphasis. The file
// keeps its historical name so no import elsewhere has to change.
import type { CSSProperties, JSX, SVGProps } from 'react';
// The /ssr build has no React context, so these work in Server and Client Components alike.
import {
  ArrowClockwiseIcon as PArrowClockwise,
  ArrowCounterClockwiseIcon as PArrowCounterClockwise,
  ArrowLeftIcon as PArrowLeft,
  ArrowRightIcon as PArrowRight,
  ArrowSquareOutIcon as PArrowSquareOut,
  ArrowUpRightIcon as PArrowUpRight,
  ArrowsClockwiseIcon as PArrowsClockwise,
  ArrowsOutIcon as PArrowsOut,
  ArrowsOutCardinalIcon as PArrowsOutCardinal,
  AtIcon as PAt,
  BellIcon as PBell,
  BookOpenIcon as PBookOpen,
  BroadcastIcon as PBroadcast,
  BuildingsIcon as PBuildings,
  CameraIcon as PCamera,
  CaretDownIcon as PCaretDown,
  CaretLeftIcon as PCaretLeft,
  CaretRightIcon as PCaretRight,
  ChartBarIcon as PChartBar,
  ChartPieIcon as PChartPie,
  ChatCircleIcon as PChatCircle,
  ChatsCircleIcon as PChatsCircle,
  CheckIcon as PCheck,
  CheckCircleIcon as PCheckCircle,
  CircleNotchIcon as PCircleNotch,
  ClockIcon as PClock,
  ClockCounterClockwiseIcon as PClockCounterClockwise,
  CloudIcon as PCloud,
  CloudArrowUpIcon as PCloudArrowUp,
  CodeIcon as PCode,
  CopyIcon as PCopy,
  CreditCardIcon as PCreditCard,
  CurrencyDollarIcon as PCurrencyDollar,
  CursorClickIcon as PCursorClick,
  DeviceMobileIcon as PDeviceMobile,
  DeviceTabletIcon as PDeviceTablet,
  DownloadSimpleIcon as PDownloadSimple,
  EnvelopeIcon as PEnvelope,
  EyeIcon as PEye,
  FileCodeIcon as PFileCode,
  FileTextIcon as PFileText,
  FilesIcon as PFiles,
  FilmStripIcon as PFilmStrip,
  FingerprintIcon as PFingerprint,
  FireIcon as PFire,
  FlaskIcon as PFlask,
  FloppyDiskIcon as PFloppyDisk,
  FolderIcon as PFolder,
  GearSixIcon as PGearSix,
  GiftIcon as PGift,
  GlobeIcon as PGlobe,
  HeartIcon as PHeart,
  HouseIcon as PHouse,
  ImageIcon as PImage,
  InfoIcon as PInfo,
  InstagramLogoIcon as PInstagramLogo,
  LinkIcon as PLink,
  LinkSimpleIcon as PLinkSimple,
  ListIcon as PList,
  LockSimpleIcon as PLockSimple,
  MagnifyingGlassIcon as PMagnifyingGlass,
  MapPinIcon as PMapPin,
  MegaphoneIcon as PMegaphone,
  MoneyIcon as PMoney,
  MonitorIcon as PMonitor,
  NotePencilIcon as PNotePencil,
  PaletteIcon as PPalette,
  PaperPlaneTiltIcon as PPaperPlaneTilt,
  PencilSimpleIcon as PPencilSimple,
  PlayIcon as PPlay,
  PlayCircleIcon as PPlayCircle,
  PlusIcon as PPlus,
  PlusCircleIcon as PPlusCircle,
  PowerIcon as PPower,
  PulseIcon as PPulse,
  QuestionIcon as PQuestion,
  SealCheckIcon as PSealCheck,
  ShieldCheckIcon as PShieldCheck,
  SidebarIcon as PSidebar,
  SidebarSimpleIcon as PSidebarSimple,
  SignOutIcon as PSignOut,
  SparkleIcon as PSparkle,
  SpeakerHighIcon as PSpeakerHigh,
  SpeakerXIcon as PSpeakerX,
  SquareHalfBottomIcon as PSquareHalfBottom,
  SquaresFourIcon as PSquaresFour,
  StackIcon as PStack,
  StorefrontIcon as PStorefront,
  TagIcon as PTag,
  TextAlignJustifyIcon as PTextAlignJustify,
  TiktokLogoIcon as PTiktokLogo,
  TrashIcon as PTrash,
  TrendUpIcon as PTrendUp,
  UploadSimpleIcon as PUploadSimple,
  UserIcon as PUser,
  UserCircleIcon as PUserCircle,
  UsersIcon as PUsers,
  VideoCameraIcon as PVideoCamera,
  WalletIcon as PWallet,
  WarningIcon as PWarning,
  WarningCircleIcon as PWarningCircle,
  WhatsappLogoIcon as PWhatsappLogo,
  WifiHighIcon as PWifiHigh,
  XIcon as PX,
  XCircleIcon as PXCircle,
  YoutubeLogoIcon as PYoutubeLogo,
} from '@phosphor-icons/react/ssr';
import type { Icon as PhosphorComponent, IconWeight } from '@phosphor-icons/react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'ref'> & {
  color?: string;
  size?: number | string;
  /** Legacy Lucide prop: 2.25+ renders the bold weight, otherwise ignored. */
  strokeWidth?: number | string;
  weight?: IconWeight;
  /** Accessible name; rendered as an SVG <title> tooltip. */
  title?: string;
};

export type LucideIcon = (props: IconProps) => JSX.Element;
export type { IconWeight };

/**
 * The app sizes icons with Tailwind classes (h-5 w-5). When a class sizes the
 * icon, CSS wins over the SVG's width/height; otherwise it falls back to 1em.
 */
function wrap(Component: PhosphorComponent, defaults: { weight?: IconWeight } = {}): LucideIcon {
  function Icon({ className, size, strokeWidth, weight, style, title, ...props }: IconProps) {
    const sized = /(?:^|\s)(?:h|w|size)-/.test(className ?? '');
    const finalStyle: CSSProperties | undefined = sized || size ? style : { width: '1em', height: '1em', ...style };
    const resolvedWeight = weight ?? (Number(strokeWidth) >= 2.25 ? 'bold' : defaults.weight ?? 'regular');
    return (
      <Component
        aria-hidden={props['aria-label'] || title ? undefined : true}
        role={title ? 'img' : undefined}
        aria-label={props['aria-label'] ?? title}
        {...props}
        size={size ?? '1em'}
        weight={resolvedWeight}
        className={`inline-block shrink-0 align-middle ${className ?? ''}`}
        style={finalStyle}
      >
        {title ? <title>{title}</title> : null}
      </Component>
    );
  }
  Icon.displayName = Component.displayName;
  return Icon;
}

function brand(paths: JSX.Element, viewBox = '0 0 24 24'): LucideIcon {
  return function BrandIcon({ className, size, style, color, strokeWidth: _strokeWidth, title, ...props }: IconProps) {
    void _strokeWidth;
    const sized = /(?:^|\s)(?:h|w|size)-/.test(className ?? '');
    return (
      <svg
        viewBox={viewBox}
        aria-hidden={props['aria-label'] || title ? undefined : true}
        {...props}
        width={size ?? (sized ? undefined : '1em')}
        height={size ?? (sized ? undefined : '1em')}
        fill={color ?? 'currentColor'}
        className={`inline-block shrink-0 align-middle ${className ?? ''}`}
        style={style}
        role={title ? 'img' : undefined}
      >
        {title ? <title>{title}</title> : null}
        {paths}
      </svg>
    );
  };
}

// ── Brand marks ────────────────────────────────────────────────────────────
export const YouTube = wrap(PYoutubeLogo, { weight: 'fill' });
export const TikTok = wrap(PTiktokLogo, { weight: 'fill' });
export const WhatsApp = wrap(PWhatsappLogo, { weight: 'fill' });
export const Instagram = wrap(PInstagramLogo);
export const Google = brand(
  <>
    <path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" fill="#4285F4" />
    <path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" fill="#34A853" />
    <path d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9l3.3-2.5Z" fill="#FBBC05" />
    <path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.8 9.4 6 12 6Z" fill="#EA4335" />
  </>,
);

// ── Interface icons (legacy name → Phosphor) ────────────────────────────────
export const Activity = wrap(PPulse);
export const AlertCircle = wrap(PWarningCircle);
export const AlertTriangle = wrap(PWarning);
export const AlignJustify = wrap(PTextAlignJustify);
export const ArrowDownTrayIcon = wrap(PDownloadSimple);
export const ArrowLeft = wrap(PArrowLeft);
export const ArrowLeftEndOnRectangleIcon = wrap(PSignOut);
export const ArrowLeftIcon = wrap(PArrowLeft);
export const ArrowPathIcon = wrap(PArrowsClockwise);
export const ArrowRight = wrap(PArrowRight);
export const ArrowRightIcon = wrap(PArrowRight);
export const ArrowUpRightIcon = wrap(PArrowUpRight);
export const ArrowUpTrayIcon = wrap(PUploadSimple);
export const AtSymbolIcon = wrap(PAt);
export const BadgeCheck = wrap(PSealCheck);
export const BanknotesIcon = wrap(PMoney);
export const BarChart2 = wrap(PChartBar);
export const Bars3Icon = wrap(PList);
export const BellIcon = wrap(PBell);
export const BookOpen = wrap(PBookOpen);
export const Building2 = wrap(PBuildings);
export const BuildingStorefrontIcon = wrap(PStorefront);
export const CameraIcon = wrap(PCamera);
export const ChartBarIcon = wrap(PChartBar);
export const ChatBubbleLeftIcon = wrap(PChatCircle);
export const ChatBubbleLeftRightIcon = wrap(PChatsCircle);
export const Check = wrap(PCheck);
export const CheckBadgeIcon = wrap(PSealCheck);
export const CheckCircle = wrap(PCheckCircle);
export const CheckCircle2 = wrap(PCheckCircle);
export const CheckCircleIcon = wrap(PCheckCircle);
export const CheckIcon = wrap(PCheck);
export const ChevronDown = wrap(PCaretDown);
export const ChevronDownIcon = wrap(PCaretDown);
export const ChevronLeft = wrap(PCaretLeft);
export const ChevronLeftIcon = wrap(PCaretLeft);
export const ChevronRight = wrap(PCaretRight);
export const ChevronRightIcon = wrap(PCaretRight);
export const ChatIcon = wrap(PChatCircle);
export const Clock = wrap(PClock);
export const Clock3 = wrap(PClock);
export const Cloud = wrap(PCloud);
export const CloudArrowUpIcon = wrap(PCloudArrowUp);
export const Code = wrap(PCode);
export const Code2 = wrap(PCode);
export const Cog6ToothIcon = wrap(PGearSix);
export const Copy = wrap(PCopy);
export const CreditCardIcon = wrap(PCreditCard);
export const CurrencyDollarIcon = wrap(PCurrencyDollar);
export const CursorArrowRaysIcon = wrap(PCursorClick);
export const DollarSign = wrap(PCurrencyDollar);
export const Download = wrap(PDownloadSimple);
export const Edit = wrap(PNotePencil);
export const EnvelopeIcon = wrap(PEnvelope);
export const ExclamationCircleIcon = wrap(PWarningCircle);
export const ExclamationTriangleIcon = wrap(PWarning);
export const ExternalLink = wrap(PArrowSquareOut);
export const Eye = wrap(PEye);
export const EyeIcon = wrap(PEye);
export const FileCode2 = wrap(PFileCode);
export const FileText = wrap(PFileText);
export const Files = wrap(PFiles);
export const Film = wrap(PFilmStrip);
export const FilmIcon = wrap(PFilmStrip);
export const FingerPrintIcon = wrap(PFingerprint);
export const FireIcon = wrap(PFire);
export const FlaskConical = wrap(PFlask);
export const Folder = wrap(PFolder);
export const Gift = wrap(PGift);
export const Globe = wrap(PGlobe);
export const GlobeAltIcon = wrap(PGlobe);
export const HeartIcon = wrap(PHeart);
export const History = wrap(PClockCounterClockwise);
export const HomeIcon = wrap(PHouse);
export const Info = wrap(PInfo);
export const Layers = wrap(PStack);
export const Link = wrap(PLink);
export const Link2 = wrap(PLinkSimple);
export const Link2Icon = wrap(PLinkSimple);
export const LinkIcon = wrap(PLink);
export const Loader = wrap(PCircleNotch);
export const Loader2 = wrap(PCircleNotch);
export const LoaderCircle = wrap(PCircleNotch);
export const LockClosedIcon = wrap(PLockSimple);
export const LockKeyhole = wrap(PLockSimple);
export const LogOut = wrap(PSignOut);
export const Mail = wrap(PEnvelope);
export const MapPin = wrap(PMapPin);
export const MapPinIcon = wrap(PMapPin);
export const Maximize = wrap(PArrowsOut);
export const Megaphone = wrap(PMegaphone);
export const MegaphoneIcon = wrap(PMegaphone);
export const MessageIcon = wrap(PChatCircle);
export const Message = wrap(PChatCircle);
export const MagnifyingGlassIcon = wrap(PMagnifyingGlass);
export const MenuIcon = wrap(PList);
export const Monitor = wrap(PMonitor);
export const Move = wrap(PArrowsOutCardinal);
export const PaperAirplaneIcon = wrap(PPaperPlaneTilt);
export const Palette = wrap(PPalette);
export const PanelBottom = wrap(PSquareHalfBottom);
export const PanelLeft = wrap(PSidebar);
export const PanelRight = wrap(PSidebarSimple);
export const PencilIcon = wrap(PPencilSimple);
export const PhotoIcon = wrap(PImage);
export const PieChart = wrap(PChartPie);
export const Play = wrap(PPlay);
export const PlayCircleIcon = wrap(PPlayCircle);
export const PlayIcon = wrap(PPlay);
export const Plus = wrap(PPlus);
export const PlusCircleIcon = wrap(PPlusCircle);
export const PlusIcon = wrap(PPlus);
export const Power = wrap(PPower);
export const PowerOff = wrap(PPower);
export const QuestionMarkCircleIcon = wrap(PQuestion);
export const Radio = wrap(PBroadcast);
export const RefreshCw = wrap(PArrowClockwise);
export const RotateCcw = wrap(PArrowCounterClockwise);
export const Save = wrap(PFloppyDisk);
export const Search = wrap(PMagnifyingGlass);
export const ShieldCheckIcon = wrap(PShieldCheck);
export const Sidebar = wrap(PSidebar);
export const Smartphone = wrap(PDeviceMobile);
export const Sparkles = wrap(PSparkle);
export const SparklesIcon = wrap(PSparkle);
export const Squares2X2Icon = wrap(PSquaresFour);
export const Tablet = wrap(PDeviceTablet);
export const Tag = wrap(PTag);
export const Trash2 = wrap(PTrash);
export const TrashIcon = wrap(PTrash);
export const TrendingUp = wrap(PTrendUp);
export const Upload = wrap(PUploadSimple);
export const User = wrap(PUser);
export const UserCircleIcon = wrap(PUserCircle);
export const UserGroupIcon = wrap(PUsers);
export const UserIcon = wrap(PUser);
export const Users = wrap(PUsers);
export const UsersIcon = wrap(PUsers);
export const VideoCameraIcon = wrap(PVideoCamera);
export const Volume2 = wrap(PSpeakerHigh);
export const VolumeX = wrap(PSpeakerX);
export const Wallet = wrap(PWallet);
export const WifiIcon = wrap(PWifiHigh);
export const X = wrap(PX);
export const XCircle = wrap(PXCircle);
export const XIcon = wrap(PX);
export const XMarkIcon = wrap(PX);

const BY_NAME: Record<string, LucideIcon> = {
  YouTube, TikTok, Google, ChatBubbleLeftIcon, MegaphoneIcon, GlobeAltIcon, PlayCircleIcon,
};

/** Legacy by-name renderer (a few places pick the icon at runtime). */
export function FlaticonIcon({ name, ...props }: IconProps & { name: string }) {
  const Icon = BY_NAME[name] ?? CircleHelpIcon;
  return <Icon {...props} />;
}

const CircleHelpIcon = wrap(PQuestion);
