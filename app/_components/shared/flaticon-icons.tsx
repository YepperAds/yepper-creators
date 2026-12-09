// App-wide icon set.
//
// Every icon name the app imports from here (a legacy mix of Heroicons- and
// Lucide-style names) maps to a crisp SVG icon from lucide-react, plus
// hand-drawn brand marks for YouTube, TikTok and Google, which Lucide no
// longer ships. The file keeps its historical name so no import elsewhere
// has to change.
import type { CSSProperties, JSX, SVGProps } from 'react';
import {
  Activity as LActivity,
  AlignJustify as LAlignJustify,
  ArrowLeft as LArrowLeft,
  ArrowRight as LArrowRight,
  ArrowUpRight as LArrowUpRight,
  AtSign,
  BadgeCheck as LBadgeCheck,
  Banknote,
  Bell,
  BookOpen as LBookOpen,
  Building2 as LBuilding2,
  Camera,
  ChartColumn,
  ChartPie,
  Check as LCheck,
  ChevronDown as LChevronDown,
  ChevronLeft as LChevronLeft,
  ChevronRight as LChevronRight,
  CircleAlert,
  CircleCheck,
  CirclePlay,
  CirclePlus,
  CircleHelp,
  CircleUser,
  CircleX,
  Clock as LClock,
  Cloud as LCloud,
  CloudUpload,
  CodeXml,
  Copy as LCopy,
  CreditCard,
  DollarSign as LDollarSign,
  Download as LDownload,
  ExternalLink as LExternalLink,
  Eye as LEye,
  FileCode2 as LFileCode2,
  FileText as LFileText,
  Files as LFiles,
  Film as LFilm,
  Fingerprint,
  Flame,
  FlaskConical as LFlaskConical,
  Folder as LFolder,
  Gift as LGift,
  Globe as LGlobe,
  Heart,
  History as LHistory,
  House,
  Image as LImage,
  Info as LInfo,
  Layers as LLayers,
  LayoutGrid,
  Link as LLink,
  Link2 as LLink2,
  LoaderCircle as LLoaderCircle,
  LockKeyhole as LLockKeyhole,
  LogOut as LLogOut,
  Mail as LMail,
  MapPin as LMapPin,
  Maximize as LMaximize,
  Megaphone as LMegaphone,
  Menu,
  MessageCircle,
  MessagesSquare,
  Monitor as LMonitor,
  MousePointerClick,
  Move as LMove,
  Palette as LPalette,
  PanelBottom as LPanelBottom,
  PanelLeft as LPanelLeft,
  PanelRight as LPanelRight,
  Pencil,
  Play as LPlay,
  Plus as LPlus,
  Power as LPower,
  PowerOff as LPowerOff,
  Radio as LRadio,
  RefreshCw as LRefreshCw,
  Repeat,
  RotateCcw as LRotateCcw,
  Save as LSave,
  Search as LSearch,
  Send,
  Settings,
  ShieldCheck,
  Smartphone as LSmartphone,
  Sparkles as LSparkles,
  SquarePen,
  Store,
  Tablet as LTablet,
  Tags,
  Trash2 as LTrash2,
  TrendingUp as LTrendingUp,
  TriangleAlert,
  Upload as LUpload,
  User as LUser,
  Users as LUsers,
  Video,
  Volume2 as LVolume2,
  VolumeX as LVolumeX,
  Wallet as LWallet,
  Wifi,
  X as LX,
  type LucideIcon as LucideComponent,
} from 'lucide-react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'ref'> & {
  color?: string;
  size?: number | string;
  strokeWidth?: number | string;
  /** Accessible name; rendered as an SVG <title> tooltip. */
  title?: string;
};

export type LucideIcon = (props: IconProps) => JSX.Element;

/**
 * Lucide icons are sized by width/height props; the app sizes icons with
 * Tailwind classes (h-5 w-5). With size unset and `className` sizing it,
 * the SVG fills the box the classes give it, and falls back to 1em.
 */
function wrap(Component: LucideComponent, defaults: { strokeWidth?: number } = {}): LucideIcon {
  function Icon({ className, size, strokeWidth, style, title, ...props }: IconProps) {
    const sized = /(?:^|\s)(?:h|w|size)-/.test(className ?? '');
    const finalStyle: CSSProperties | undefined = sized || size ? style : { width: '1em', height: '1em', ...style };
    return (
      <Component
        aria-hidden={props['aria-label'] || title ? undefined : true}
        role={title ? 'img' : undefined}
        aria-label={props['aria-label'] ?? title}
        {...props}
        size={size ?? (sized ? undefined : '1em')}
        strokeWidth={strokeWidth ?? defaults.strokeWidth ?? 2}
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
export const YouTube = brand(
  <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />,
);
export const TikTok = brand(
  <path d="M16.6 5.8a4.3 4.3 0 0 1-1-2.8h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.8 5.8 0 0 0-.8-.1 5.8 5.8 0 1 0 5.8 5.8V9.1a7.4 7.4 0 0 0 4.3 1.4V7.4a4.3 4.3 0 0 1-3.4-1.6Z" />,
);
export const Google = brand(
  <>
    <path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" fill="#4285F4" />
    <path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" fill="#34A853" />
    <path d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9l3.3-2.5Z" fill="#FBBC05" />
    <path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.8 9.4 6 12 6Z" fill="#EA4335" />
  </>,
);

// ── Interface icons (legacy name → Lucide) ────────────────────────────────
export const Activity = wrap(LActivity);
export const AlertCircle = wrap(CircleAlert);
export const AlertTriangle = wrap(TriangleAlert);
export const AlignJustify = wrap(LAlignJustify);
export const ArrowDownTrayIcon = wrap(LDownload);
export const ArrowLeft = wrap(LArrowLeft);
export const ArrowLeftEndOnRectangleIcon = wrap(LLogOut);
export const ArrowLeftIcon = wrap(LArrowLeft);
export const ArrowPathIcon = wrap(Repeat);
export const ArrowRight = wrap(LArrowRight);
export const ArrowRightIcon = wrap(LArrowRight);
export const ArrowUpRightIcon = wrap(LArrowUpRight);
export const ArrowUpTrayIcon = wrap(LUpload);
export const AtSymbolIcon = wrap(AtSign);
export const BadgeCheck = wrap(LBadgeCheck);
export const BanknotesIcon = wrap(Banknote);
export const BarChart2 = wrap(ChartColumn);
export const Bars3Icon = wrap(Menu);
export const BellIcon = wrap(Bell);
export const BookOpen = wrap(LBookOpen);
export const Building2 = wrap(LBuilding2);
export const BuildingStorefrontIcon = wrap(Store);
export const CameraIcon = wrap(Camera);
export const ChartBarIcon = wrap(ChartColumn);
export const ChatBubbleLeftIcon = wrap(MessageCircle);
export const ChatBubbleLeftRightIcon = wrap(MessagesSquare);
export const Check = wrap(LCheck);
export const CheckBadgeIcon = wrap(LBadgeCheck);
export const CheckCircle = wrap(CircleCheck);
export const CheckCircle2 = wrap(CircleCheck);
export const CheckCircleIcon = wrap(CircleCheck);
export const CheckIcon = wrap(LCheck);
export const ChevronDown = wrap(LChevronDown);
export const ChevronDownIcon = wrap(LChevronDown);
export const ChevronLeft = wrap(LChevronLeft);
export const ChevronLeftIcon = wrap(LChevronLeft);
export const ChevronRight = wrap(LChevronRight);
export const ChevronRightIcon = wrap(LChevronRight);
export const ChatIcon = wrap(MessageCircle);
export const Clock = wrap(LClock);
export const Clock3 = wrap(LClock);
export const Cloud = wrap(LCloud);
export const CloudArrowUpIcon = wrap(CloudUpload);
export const Code = wrap(CodeXml);
export const Code2 = wrap(CodeXml);
export const Cog6ToothIcon = wrap(Settings);
export const Copy = wrap(LCopy);
export const CreditCardIcon = wrap(CreditCard);
export const CurrencyDollarIcon = wrap(LDollarSign);
export const CursorArrowRaysIcon = wrap(MousePointerClick);
export const DollarSign = wrap(LDollarSign);
export const Download = wrap(LDownload);
export const Edit = wrap(SquarePen);
export const EnvelopeIcon = wrap(LMail);
export const ExclamationCircleIcon = wrap(CircleAlert);
export const ExclamationTriangleIcon = wrap(TriangleAlert);
export const ExternalLink = wrap(LExternalLink);
export const Eye = wrap(LEye);
export const EyeIcon = wrap(LEye);
export const FileCode2 = wrap(LFileCode2);
export const FileText = wrap(LFileText);
export const Files = wrap(LFiles);
export const Film = wrap(LFilm);
export const FilmIcon = wrap(LFilm);
export const FingerPrintIcon = wrap(Fingerprint);
export const FireIcon = wrap(Flame);
export const FlaskConical = wrap(LFlaskConical);
export const Folder = wrap(LFolder);
export const Gift = wrap(LGift);
export const Globe = wrap(LGlobe);
export const GlobeAltIcon = wrap(LGlobe);
export const HeartIcon = wrap(Heart);
export const History = wrap(LHistory);
export const HomeIcon = wrap(House);
export const Info = wrap(LInfo);
export const Layers = wrap(LLayers);
export const Link = wrap(LLink);
export const Link2 = wrap(LLink2);
export const Link2Icon = wrap(LLink2);
export const LinkIcon = wrap(LLink);
export const Loader = wrap(LLoaderCircle);
export const Loader2 = wrap(LLoaderCircle);
export const LoaderCircle = wrap(LLoaderCircle);
export const LockClosedIcon = wrap(LLockKeyhole);
export const LockKeyhole = wrap(LLockKeyhole);
export const LogOut = wrap(LLogOut);
export const Mail = wrap(LMail);
export const MapPin = wrap(LMapPin);
export const MapPinIcon = wrap(LMapPin);
export const Maximize = wrap(LMaximize);
export const Megaphone = wrap(LMegaphone);
export const MegaphoneIcon = wrap(LMegaphone);
export const MessageIcon = wrap(MessageCircle);
export const Message = wrap(MessageCircle);
export const MagnifyingGlassIcon = wrap(LSearch);
export const MenuIcon = wrap(Menu);
export const Monitor = wrap(LMonitor);
export const Move = wrap(LMove);
export const PaperAirplaneIcon = wrap(Send);
export const Palette = wrap(LPalette);
export const PanelBottom = wrap(LPanelBottom);
export const PanelLeft = wrap(LPanelLeft);
export const PanelRight = wrap(LPanelRight);
export const PencilIcon = wrap(Pencil);
export const PhotoIcon = wrap(LImage);
export const PieChart = wrap(ChartPie);
export const Play = wrap(LPlay);
export const PlayCircleIcon = wrap(CirclePlay);
export const PlayIcon = wrap(LPlay);
export const Plus = wrap(LPlus);
export const PlusCircleIcon = wrap(CirclePlus);
export const PlusIcon = wrap(LPlus);
export const Power = wrap(LPower);
export const PowerOff = wrap(LPowerOff);
export const QuestionMarkCircleIcon = wrap(CircleHelp);
export const Radio = wrap(LRadio);
export const RefreshCw = wrap(LRefreshCw);
export const RotateCcw = wrap(LRotateCcw);
export const Save = wrap(LSave);
export const Search = wrap(LSearch);
export const ShieldCheckIcon = wrap(ShieldCheck);
export const Sidebar = wrap(LPanelLeft);
export const Smartphone = wrap(LSmartphone);
export const Sparkles = wrap(LSparkles);
export const SparklesIcon = wrap(LSparkles);
export const Squares2X2Icon = wrap(LayoutGrid);
export const Tablet = wrap(LTablet);
export const Tag = wrap(Tags);
export const Trash2 = wrap(LTrash2);
export const TrashIcon = wrap(LTrash2);
export const TrendingUp = wrap(LTrendingUp);
export const Upload = wrap(LUpload);
export const User = wrap(LUser);
export const UserCircleIcon = wrap(CircleUser);
export const UserGroupIcon = wrap(LUsers);
export const UserIcon = wrap(LUser);
export const Users = wrap(LUsers);
export const UsersIcon = wrap(LUsers);
export const VideoCameraIcon = wrap(Video);
export const Volume2 = wrap(LVolume2);
export const VolumeX = wrap(LVolumeX);
export const Wallet = wrap(LWallet);
export const WifiIcon = wrap(Wifi);
export const X = wrap(LX);
export const XCircle = wrap(CircleX);
export const XIcon = wrap(LX);
export const XMarkIcon = wrap(LX);

const BY_NAME: Record<string, LucideIcon> = {
  YouTube, TikTok, Google, ChatBubbleLeftIcon, MegaphoneIcon, GlobeAltIcon, PlayCircleIcon,
};

/** Legacy by-name renderer (a few places pick the icon at runtime). */
export function FlaticonIcon({ name, ...props }: IconProps & { name: string }) {
  const Icon = BY_NAME[name] ?? CircleHelpIcon;
  return <Icon {...props} />;
}

const CircleHelpIcon = wrap(CircleHelp);
