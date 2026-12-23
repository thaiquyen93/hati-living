export type ExecutiveRole = "admin" | "manager";
type Feature = { href: string; label: string; symbol: string; keywords?: string; admin?: true; searchOnly?: true };
type Group = { title: string; links: Feature[] };

const catalog: Group[] = [
  {
    title: "Tổng quan",
    links: [{ href: "/workspace", label: "Trung tâm điều hành", symbol: "◈", keywords: "không gian làm việc" }],
  },
  {
    title: "Bất động sản",
    links: [
      { href: "/livo-preview-live", label: "Danh sách phòng", symbol: "⌂", keywords: "phòng trống" },
      { href: "/rooms/premium", label: "Kho phòng", symbol: "▦", keywords: "nguồn phòng kiểm duyệt" },
      { href: "/rooms/new", label: "Đăng phòng", symbol: "＋", keywords: "thêm" },
      { href: "/buildings", label: "Tòa nhà", symbol: "▤", keywords: "tòa nhà building chủ nhà" },
    ],
  },
  {
    title: "Kinh doanh & Lương",
    links: [
      { href: "/visits", label: "Lịch dẫn khách", symbol: "✓", keywords: "ticket telegram saler ctv" },
      { href: "/finance/deposit", label: "Khai báo đặt cọc", symbol: "₫", keywords: "đặt cọc chốt phòng" },
      { href: "/finance", label: "Tài chính & Lương", symbol: "₫", keywords: "doanh thu hoa hồng chính sách kỳ lương" },
    ],
  },
  {
    title: "Quản trị",
    links: [
      { href: "/employees/premium", label: "Nhân sự & CTV", symbol: "◎", keywords: "tài khoản level" },
      { href: "/rooms/deletion", label: "Yêu cầu xóa / Thùng rác", symbol: "▧" },
      { href: "/admin/telegram", label: "Bot Telegram", symbol: "✈", keywords: "telegram nhóm ticket mẫu tin nhắn", admin: true, searchOnly: true },
      { href: "/admin/appearance", label: "Giao diện hệ thống", symbol: "◈", admin: true, searchOnly: true },
    ],
  },
];

export const sections = [
  { href: "/visits", label: "Lịch dẫn", symbol: "✓", keywords: "ticket" },
  { href: "/finance", label: "Tài chính", symbol: "₫", keywords: "lương hoa hồng" },
] as const;

export function featureGroups(role: string | null, _management = false): Group[] {
  if (role !== "admin" && role !== "manager") return [];
  return catalog.map(({ title, links }) => ({
    title,
    links: links.filter(item => !item.admin || role === "admin"),
  }));
}

export function findFeatures(groups: Group[], query: string) {
  const words = query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim().split(/\s+/);
  return groups.flatMap(g =>
    g.links.filter(item => {
      const text = [item.label, item.keywords, g.title].join(" ").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
      return words.every(w => text.includes(w));
    }).map(item => ({ ...item, category: g.title }))
  );
}
