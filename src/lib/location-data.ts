
export const LOCATION_CITY = "TP. Hồ Chí Minh";

export const DISTRICTS = [
  "Quận 1",
  "Quận 3",
  "Quận 4",
  "Quận 5",
  "Quận 6",
  "Quận 7",
  "Quận 8",
  "Quận 10",
  "Quận 11",
  "Quận 12",
  "Gò Vấp",
  "Bình Thạnh",
  "Phú Nhuận",
  "Tân Bình",
  "Tân Phú",
  "Bình Tân",
  "Thủ Đức",
  "Bình Chánh",
  "Nhà Bè",
  "Hóc Môn",
  "Củ Chi",
  "Cần Giờ",
] as const;

export const WARDS_BY_DISTRICT: Record<string, string[]> = {
  "Quận 1": ["Phường Sài Gòn","Phường Tân Định","Phường Bến Thành","Phường Cầu Ông Lãnh"],
  "Quận 3": ["Phường Bàn Cờ","Phường Xuân Hòa","Phường Nhiêu Lộc"],
  "Quận 4": ["Phường Xóm Chiếu","Phường Khánh Hội","Phường Vĩnh Hội"],
  "Quận 5": ["Phường Chợ Quán","Phường An Đông","Phường Chợ Lớn"],
  "Quận 6": ["Phường Bình Tây","Phường Bình Tiên","Phường Bình Phú","Phường Phú Lâm"],
  "Quận 7": ["Phường Tân Thuận","Phường Phú Thuận","Phường Tân Mỹ","Phường Tân Hưng"],
  "Quận 8": ["Phường Chánh Hưng","Phường Phú Định","Phường Bình Đông","Phường Bình Phú","Xã Tân Nhựt","Xã Bình Hưng"],
  "Quận 10": ["Phường Diên Hồng","Phường Vườn Lài","Phường Hòa Hưng"],
  "Quận 11": ["Phường Minh Phụng","Phường Bình Thới","Phường Hòa Bình","Phường Phú Thọ"],
  "Quận 12": ["Phường Đông Hưng Thuận","Phường Trung Mỹ Tây","Phường Tân Thới Hiệp","Phường Thới An","Phường An Phú Đông"],
  "Gò Vấp": ["Phường Hạnh Thông","Phường An Nhơn","Phường Gò Vấp","Phường An Hội Đông","Phường Thông Tây Hội","Phường An Hội Tây"],
  "Bình Thạnh": ["Phường Gia Định","Phường Bình Thạnh","Phường Bình Lợi Trung","Phường Thạnh Mỹ Tây","Phường Bình Quới"],
  "Phú Nhuận": ["Phường Đức Nhuận","Phường Cầu Kiệu","Phường Phú Nhuận"],
  "Tân Bình": ["Phường Tân Sơn Hòa","Phường Tân Sơn Nhất","Phường Tân Hòa","Phường Bảy Hiền","Phường Tân Bình","Phường Tân Sơn"],
  "Tân Phú": ["Phường Tây Thạnh","Phường Tân Sơn Nhì","Phường Phú Thọ Hòa","Phường Tân Phú","Phường Phú Thạnh","Phường Bình Hưng Hòa"],
  "Bình Tân": ["Phường An Lạc","Phường Bình Tân","Phường Tân Tạo","Phường Bình Trị Đông","Phường Bình Hưng Hòa","Xã Tân Vĩnh Lộc","Xã Tân Nhựt"],
  "Thủ Đức": ["Phường Hiệp Bình","Phường Thủ Đức","Phường Tam Bình","Phường Linh Xuân","Phường Tăng Nhơn Phú","Phường Long Bình","Phường Long Phước","Phường Long Trường","Phường Cát Lái","Phường Bình Trưng","Phường Phước Long","Phường An Khánh"],
  "Bình Chánh": ["Xã Vĩnh Lộc","Xã Tân Vĩnh Lộc","Xã Bình Lợi","Xã Tân Nhựt","Xã Bình Chánh","Xã Hưng Long","Xã Bình Hưng","Phường Bình Đông","Phường Tân Tạo"],
  "Nhà Bè": ["Xã Nhà Bè","Xã Hiệp Phước"],
  "Hóc Môn": ["Xã Đông Thạnh","Xã Hóc Môn","Xã Xuân Thới Sơn","Xã Bà Điểm"],
  "Củ Chi": ["Xã Củ Chi","Xã Tân An Hội","Xã Thái Mỹ","Xã An Nhơn Tây","Xã Nhuận Đức","Xã Phú Hòa Đông","Xã Bình Mỹ"],
  "Cần Giờ": ["Xã Bình Khánh","Xã An Thới Đông","Xã Cần Giờ","Xã Thạnh An"],
};

// Goi y ten duong theo khu vuc,
// khong khang dinh duong thuoc mot phuong cu the.

export const STREETS_BY_DISTRICT: Record<string, string[]> = {
  "Gò Vấp": [
    "Nguyễn Oanh",
    "Quang Trung",
    "Phan Văn Trị",
    "Nguyễn Thái Sơn",
    "Phạm Văn Đồng",
    "Lê Đức Thọ",
    "Lê Văn Thọ",
    "Thống Nhất",
    "Nguyễn Văn Lượng",
    "Phạm Văn Chiêu",
    "Lê Lợi",
    "Nguyễn Kiệm",
    "Dương Quảng Hàm",
    "Nguyễn Văn Công",
    "Nguyễn Tư Giản",
    "Cây Trâm",
  ],
};

export function normalizeLocation(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function getWards(district: string): string[] {
  return WARDS_BY_DISTRICT[district] || [];
}

export function getStreets(
  district: string,
  keyword = ""
): string[] {
  const streets = STREETS_BY_DISTRICT[district] || [];
  const query = normalizeLocation(keyword);

  return streets.filter(street =>
    normalizeLocation(street).includes(query)
  );
}

export function formatLocation(location: {
  city?: string | null;
  district?: string | null;
  ward?: string | null;
  street?: string | null;
}) {
  return [
    location.street,
    location.ward,
    location.district,
    location.city,
  ]
    .filter(Boolean)
    .join(", ");
}

