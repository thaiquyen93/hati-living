// HATI Smart Address: official 2025 administrative reorganization.
 // Source: Nghị quyết 1685/NQ-UBTVQH15, Điều 1 (clauses 1–78, 113–135).
 // https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-1685-nq-ubtvqh15-sap-xep-cac-dvhc-cap-xa-cua-thanh-pho-ho-chi-minh-nam-2025-119250616211341304.htm
 // Multiple destinations are intentionally retained for split wards.
import { getWards } from "./location-data";

const LEGACY_WARDS: Record<string, Record<string, readonly string[]>> = {
  "Quận 1": {
    "Phường Bến Nghé": [
      "Phường Sài Gòn"
    ],
    "Phường Đa Kao": [
      "Phường Sài Gòn",
      "Phường Tân Định"
    ],
    "Phường Nguyễn Thái Bình": [
      "Phường Sài Gòn",
      "Phường Bến Thành"
    ],
    "Phường Tân Định": [
      "Phường Tân Định"
    ],
    "Phường Bến Thành": [
      "Phường Bến Thành"
    ],
    "Phường Phạm Ngũ Lão": [
      "Phường Bến Thành"
    ],
    "Phường Cầu Ông Lãnh": [
      "Phường Bến Thành",
      "Phường Cầu Ông Lãnh"
    ],
    "Phường Nguyễn Cư Trinh": [
      "Phường Cầu Ông Lãnh"
    ],
    "Phường Cầu Kho": [
      "Phường Cầu Ông Lãnh"
    ],
    "Phường Cô Giang": [
      "Phường Cầu Ông Lãnh"
    ]
  },
  "Quận 3": {
    "Phường 1": [
      "Phường Bàn Cờ"
    ],
    "Phường 2": [
      "Phường Bàn Cờ"
    ],
    "Phường 3": [
      "Phường Bàn Cờ"
    ],
    "Phường 5": [
      "Phường Bàn Cờ"
    ],
    "Phường 4": [
      "Phường Bàn Cờ",
      "Phường Xuân Hòa"
    ],
    "Phường Võ Thị Sáu": [
      "Phường Xuân Hòa"
    ],
    "Phường 9": [
      "Phường Nhiêu Lộc"
    ],
    "Phường 11": [
      "Phường Nhiêu Lộc"
    ],
    "Phường 12": [
      "Phường Nhiêu Lộc"
    ],
    "Phường 14": [
      "Phường Nhiêu Lộc"
    ]
  },
  "Quận 4": {
    "Phường 13": [
      "Phường Xóm Chiếu"
    ],
    "Phường 16": [
      "Phường Xóm Chiếu"
    ],
    "Phường 18": [
      "Phường Xóm Chiếu"
    ],
    "Phường 15": [
      "Phường Xóm Chiếu",
      "Phường Khánh Hội"
    ],
    "Phường 8": [
      "Phường Khánh Hội"
    ],
    "Phường 9": [
      "Phường Khánh Hội"
    ],
    "Phường 2": [
      "Phường Khánh Hội",
      "Phường Vĩnh Hội"
    ],
    "Phường 4": [
      "Phường Khánh Hội",
      "Phường Vĩnh Hội"
    ],
    "Phường 1": [
      "Phường Vĩnh Hội"
    ],
    "Phường 3": [
      "Phường Vĩnh Hội"
    ]
  },
  "Quận 5": {
    "Phường 1": [
      "Phường Chợ Quán"
    ],
    "Phường 2": [
      "Phường Chợ Quán"
    ],
    "Phường 4": [
      "Phường Chợ Quán"
    ],
    "Phường 5": [
      "Phường An Đông"
    ],
    "Phường 7": [
      "Phường An Đông"
    ],
    "Phường 9": [
      "Phường An Đông"
    ],
    "Phường 11": [
      "Phường Chợ Lớn"
    ],
    "Phường 12": [
      "Phường Chợ Lớn"
    ],
    "Phường 13": [
      "Phường Chợ Lớn"
    ],
    "Phường 14": [
      "Phường Chợ Lớn"
    ]
  },
  "Quận 6": {
    "Phường 2": [
      "Phường Bình Tây"
    ],
    "Phường 9": [
      "Phường Bình Tây"
    ],
    "Phường 1": [
      "Phường Bình Tiên"
    ],
    "Phường 7": [
      "Phường Bình Tiên"
    ],
    "Phường 8": [
      "Phường Bình Tiên"
    ],
    "Phường 10": [
      "Phường Bình Phú"
    ],
    "Phường 11": [
      "Phường Bình Phú"
    ],
    "Phường 12": [
      "Phường Phú Lâm"
    ],
    "Phường 13": [
      "Phường Phú Lâm"
    ],
    "Phường 14": [
      "Phường Phú Lâm"
    ]
  },
  "Quận 7": {
    "Phường Bình Thuận": [
      "Phường Tân Thuận"
    ],
    "Phường Tân Thuận Đông": [
      "Phường Tân Thuận"
    ],
    "Phường Tân Thuận Tây": [
      "Phường Tân Thuận"
    ],
    "Phường Phú Thuận": [
      "Phường Phú Thuận"
    ],
    "Phường Phú Mỹ": [
      "Phường Phú Thuận",
      "Phường Tân Mỹ"
    ],
    "Phường Tân Phú": [
      "Phường Tân Mỹ"
    ],
    "Phường Tân Phong": [
      "Phường Tân Hưng"
    ],
    "Phường Tân Quy": [
      "Phường Tân Hưng"
    ],
    "Phường Tân Kiểng": [
      "Phường Tân Hưng"
    ],
    "Phường Tân Hưng": [
      "Phường Tân Hưng"
    ]
  },
  "Quận 8": {
    "Phường 4": [
      "Phường Chánh Hưng"
    ],
    "Phường Rạch Ông": [
      "Phường Chánh Hưng"
    ],
    "Phường Hưng Phú": [
      "Phường Chánh Hưng"
    ],
    "Phường 5": [
      "Phường Chánh Hưng",
      "Phường Bình Đông"
    ],
    "Phường 14": [
      "Phường Phú Định"
    ],
    "Phường 15": [
      "Phường Phú Định"
    ],
    "Phường Xóm Củi": [
      "Phường Phú Định"
    ],
    "Phường 16": [
      "Phường Phú Định",
      "Phường Bình Phú",
      "Xã Tân Nhựt"
    ],
    "Phường 6": [
      "Phường Bình Đông"
    ],
    "Phường 7": [
      "Phường Bình Đông",
      "Xã Bình Hưng"
    ]
  },
  "Quận 10": {
    "Phường 6": [
      "Phường Diên Hồng"
    ],
    "Phường 8": [
      "Phường Diên Hồng"
    ],
    "Phường 14": [
      "Phường Diên Hồng",
      "Phường Hòa Hưng"
    ],
    "Phường 1": [
      "Phường Vườn Lài"
    ],
    "Phường 2": [
      "Phường Vườn Lài"
    ],
    "Phường 4": [
      "Phường Vườn Lài"
    ],
    "Phường 9": [
      "Phường Vườn Lài"
    ],
    "Phường 10": [
      "Phường Vườn Lài"
    ],
    "Phường 12": [
      "Phường Hòa Hưng"
    ],
    "Phường 13": [
      "Phường Hòa Hưng"
    ],
    "Phường 15": [
      "Phường Hòa Hưng"
    ]
  },
  "Quận 11": {
    "Phường 1": [
      "Phường Minh Phụng"
    ],
    "Phường 7": [
      "Phường Minh Phụng"
    ],
    "Phường 16": [
      "Phường Minh Phụng"
    ],
    "Phường 3": [
      "Phường Bình Thới"
    ],
    "Phường 10": [
      "Phường Bình Thới"
    ],
    "Phường 8": [
      "Phường Bình Thới",
      "Phường Phú Thọ"
    ],
    "Phường 5": [
      "Phường Hòa Bình"
    ],
    "Phường 14": [
      "Phường Hòa Bình"
    ],
    "Phường 11": [
      "Phường Phú Thọ"
    ],
    "Phường 15": [
      "Phường Phú Thọ"
    ]
  },
  "Quận 12": {
    "Phường Tân Thới Nhất": [
      "Phường Đông Hưng Thuận"
    ],
    "Phường Tân Hưng Thuận": [
      "Phường Đông Hưng Thuận"
    ],
    "Phường Đông Hưng Thuận": [
      "Phường Đông Hưng Thuận"
    ],
    "Phường Tân Chánh Hiệp": [
      "Phường Trung Mỹ Tây"
    ],
    "Phường Trung Mỹ Tây": [
      "Phường Trung Mỹ Tây"
    ],
    "Phường Hiệp Thành": [
      "Phường Tân Thới Hiệp"
    ],
    "Phường Tân Thới Hiệp": [
      "Phường Tân Thới Hiệp"
    ],
    "Phường Thạnh Xuân": [
      "Phường Thới An"
    ],
    "Phường Thới An": [
      "Phường Thới An"
    ],
    "Phường Thạnh Lộc": [
      "Phường An Phú Đông"
    ],
    "Phường An Phú Đông": [
      "Phường An Phú Đông"
    ]
  },
  "Gò Vấp": {
    "Phường 1": [
      "Phường Hạnh Thông"
    ],
    "Phường 3": [
      "Phường Hạnh Thông"
    ],
    "Phường 5": [
      "Phường An Nhơn"
    ],
    "Phường 6": [
      "Phường An Nhơn"
    ],
    "Phường 10": [
      "Phường Gò Vấp"
    ],
    "Phường 17": [
      "Phường Gò Vấp"
    ],
    "Phường 15": [
      "Phường An Hội Đông"
    ],
    "Phường 16": [
      "Phường An Hội Đông"
    ],
    "Phường 8": [
      "Phường Thông Tây Hội"
    ],
    "Phường 11": [
      "Phường Thông Tây Hội"
    ],
    "Phường 12": [
      "Phường An Hội Tây"
    ],
    "Phường 14": [
      "Phường An Hội Tây"
    ]
  },
  "Bình Thạnh": {
    "Phường 1": [
      "Phường Gia Định"
    ],
    "Phường 2": [
      "Phường Gia Định"
    ],
    "Phường 7": [
      "Phường Gia Định"
    ],
    "Phường 17": [
      "Phường Gia Định"
    ],
    "Phường 12": [
      "Phường Bình Thạnh"
    ],
    "Phường 14": [
      "Phường Bình Thạnh"
    ],
    "Phường 26": [
      "Phường Bình Thạnh"
    ],
    "Phường 5": [
      "Phường Bình Lợi Trung"
    ],
    "Phường 11": [
      "Phường Bình Lợi Trung"
    ],
    "Phường 13": [
      "Phường Bình Lợi Trung"
    ],
    "Phường 19": [
      "Phường Thạnh Mỹ Tây"
    ],
    "Phường 22": [
      "Phường Thạnh Mỹ Tây"
    ],
    "Phường 25": [
      "Phường Thạnh Mỹ Tây"
    ],
    "Phường 27": [
      "Phường Bình Quới"
    ],
    "Phường 28": [
      "Phường Bình Quới"
    ]
  },
  "Phú Nhuận": {
    "Phường 4": [
      "Phường Đức Nhuận"
    ],
    "Phường 5": [
      "Phường Đức Nhuận"
    ],
    "Phường 9": [
      "Phường Đức Nhuận"
    ],
    "Phường 1": [
      "Phường Cầu Kiệu"
    ],
    "Phường 2": [
      "Phường Cầu Kiệu"
    ],
    "Phường 7": [
      "Phường Cầu Kiệu"
    ],
    "Phường 15": [
      "Phường Cầu Kiệu",
      "Phường Phú Nhuận"
    ],
    "Phường 8": [
      "Phường Phú Nhuận"
    ],
    "Phường 10": [
      "Phường Phú Nhuận"
    ],
    "Phường 11": [
      "Phường Phú Nhuận"
    ],
    "Phường 13": [
      "Phường Phú Nhuận"
    ]
  },
  "Tân Bình": {
    "Phường 1": [
      "Phường Tân Sơn Hòa"
    ],
    "Phường 2": [
      "Phường Tân Sơn Hòa"
    ],
    "Phường 3": [
      "Phường Tân Sơn Hòa"
    ],
    "Phường 4": [
      "Phường Tân Sơn Nhất"
    ],
    "Phường 5": [
      "Phường Tân Sơn Nhất"
    ],
    "Phường 7": [
      "Phường Tân Sơn Nhất"
    ],
    "Phường 6": [
      "Phường Tân Hòa"
    ],
    "Phường 8": [
      "Phường Tân Hòa"
    ],
    "Phường 9": [
      "Phường Tân Hòa"
    ],
    "Phường 10": [
      "Phường Bảy Hiền"
    ],
    "Phường 11": [
      "Phường Bảy Hiền"
    ],
    "Phường 12": [
      "Phường Bảy Hiền"
    ],
    "Phường 13": [
      "Phường Tân Bình"
    ],
    "Phường 14": [
      "Phường Tân Bình"
    ],
    "Phường 15": [
      "Phường Tân Bình",
      "Phường Tân Sơn"
    ]
  },
  "Tân Phú": {
    "Phường Tây Thạnh": [
      "Phường Tây Thạnh"
    ],
    "Phường Sơn Kỳ": [
      "Phường Tây Thạnh",
      "Phường Tân Sơn Nhì",
      "Phường Bình Hưng Hòa"
    ],
    "Phường Tân Sơn Nhì": [
      "Phường Tân Sơn Nhì"
    ],
    "Phường Tân Quý": [
      "Phường Tân Sơn Nhì",
      "Phường Phú Thọ Hòa"
    ],
    "Phường Tân Thành": [
      "Phường Tân Sơn Nhì",
      "Phường Phú Thọ Hòa",
      "Phường Tân Phú"
    ],
    "Phường Phú Thọ Hòa": [
      "Phường Phú Thọ Hòa"
    ],
    "Phường Phú Trung": [
      "Phường Tân Phú"
    ],
    "Phường Hòa Thạnh": [
      "Phường Tân Phú"
    ],
    "Phường Tân Thới Hòa": [
      "Phường Tân Phú",
      "Phường Phú Thạnh"
    ],
    "Phường Hiệp Tân": [
      "Phường Phú Thạnh"
    ],
    "Phường Phú Thạnh": [
      "Phường Phú Thạnh"
    ]
  },
  "Bình Tân": {
    "Phường Bình Trị Đông B": [
      "Phường An Lạc"
    ],
    "Phường An Lạc A": [
      "Phường An Lạc"
    ],
    "Phường An Lạc": [
      "Phường An Lạc"
    ],
    "Phường Bình Hưng Hòa B": [
      "Phường Bình Tân"
    ],
    "Phường Bình Trị Đông A": [
      "Phường Bình Tân",
      "Phường Bình Trị Đông"
    ],
    "Phường Tân Tạo": [
      "Phường Bình Tân",
      "Phường Tân Tạo",
      "Xã Tân Vĩnh Lộc"
    ],
    "Phường Tân Tạo A": [
      "Phường Tân Tạo",
      "Xã Tân Nhựt"
    ],
    "Phường Bình Trị Đông": [
      "Phường Bình Trị Đông"
    ],
    "Phường Bình Hưng Hòa A": [
      "Phường Bình Trị Đông",
      "Phường Bình Hưng Hòa"
    ],
    "Phường Bình Hưng Hòa": [
      "Phường Bình Hưng Hòa"
    ]
  },
  "Thủ Đức": {
    "Phường Hiệp Bình Chánh": [
      "Phường Hiệp Bình"
    ],
    "Phường Hiệp Bình Phước": [
      "Phường Hiệp Bình"
    ],
    "Phường Linh Đông": [
      "Phường Hiệp Bình",
      "Phường Thủ Đức"
    ],
    "Phường Bình Thọ": [
      "Phường Thủ Đức"
    ],
    "Phường Linh Chiểu": [
      "Phường Thủ Đức"
    ],
    "Phường Trường Thọ": [
      "Phường Thủ Đức"
    ],
    "Phường Linh Tây": [
      "Phường Thủ Đức",
      "Phường Linh Xuân"
    ],
    "Phường Bình Chiểu": [
      "Phường Tam Bình"
    ],
    "Phường Tam Phú": [
      "Phường Tam Bình"
    ],
    "Phường Tam Bình": [
      "Phường Tam Bình"
    ],
    "Phường Linh Trung": [
      "Phường Linh Xuân"
    ],
    "Phường Linh Xuân": [
      "Phường Linh Xuân"
    ],
    "Phường Tân Phú": [
      "Phường Tăng Nhơn Phú"
    ],
    "Phường Hiệp Phú": [
      "Phường Tăng Nhơn Phú"
    ],
    "Phường Tăng Nhơn Phú A": [
      "Phường Tăng Nhơn Phú"
    ],
    "Phường Tăng Nhơn Phú B": [
      "Phường Tăng Nhơn Phú"
    ],
    "Phường Long Thạnh Mỹ": [
      "Phường Tăng Nhơn Phú",
      "Phường Long Bình"
    ],
    "Phường Long Bình": [
      "Phường Long Bình"
    ],
    "Phường Trường Thạnh": [
      "Phường Long Phước"
    ],
    "Phường Long Phước": [
      "Phường Long Phước"
    ],
    "Phường Phú Hữu": [
      "Phường Long Trường"
    ],
    "Phường Long Trường": [
      "Phường Long Trường"
    ],
    "Phường Thạnh Mỹ Lợi": [
      "Phường Cát Lái"
    ],
    "Phường Cát Lái": [
      "Phường Cát Lái"
    ],
    "Phường Bình Trưng Đông": [
      "Phường Bình Trưng"
    ],
    "Phường Bình Trưng Tây": [
      "Phường Bình Trưng"
    ],
    "Phường An Phú": [
      "Phường Bình Trưng",
      "Phường An Khánh"
    ],
    "Phường Phước Bình": [
      "Phường Phước Long"
    ],
    "Phường Phước Long A": [
      "Phường Phước Long"
    ],
    "Phường Phước Long B": [
      "Phường Phước Long"
    ],
    "Phường Thủ Thiêm": [
      "Phường An Khánh"
    ],
    "Phường An Lợi Đông": [
      "Phường An Khánh"
    ],
    "Phường Thảo Điền": [
      "Phường An Khánh"
    ],
    "Phường An Khánh": [
      "Phường An Khánh"
    ]
  },
  "Bình Chánh": {
    "Xã Vĩnh Lộc A": [
      "Xã Vĩnh Lộc"
    ],
    "Xã Phạm Văn Hai": [
      "Xã Vĩnh Lộc",
      "Xã Tân Vĩnh Lộc"
    ],
    "Xã Vĩnh Lộc B": [
      "Xã Tân Vĩnh Lộc"
    ],
    "Xã Lê Minh Xuân": [
      "Xã Bình Lợi"
    ],
    "Xã Bình Lợi": [
      "Xã Bình Lợi"
    ],
    "Thị trấn Tân Túc": [
      "Xã Tân Nhựt"
    ],
    "Xã Tân Nhựt": [
      "Xã Tân Nhựt"
    ],
    "Xã Tân Kiên": [
      "Xã Tân Nhựt",
      "Phường Tân Tạo"
    ],
    "Xã Tân Quý Tây": [
      "Xã Bình Chánh"
    ],
    "Xã Bình Chánh": [
      "Xã Bình Chánh"
    ],
    "Xã An Phú Tây": [
      "Xã Bình Chánh",
      "Phường Bình Đông"
    ],
    "Xã Đa Phước": [
      "Xã Hưng Long"
    ],
    "Xã Qui Đức": [
      "Xã Hưng Long"
    ],
    "Xã Hưng Long": [
      "Xã Hưng Long"
    ],
    "Xã Phong Phú": [
      "Xã Bình Hưng"
    ],
    "Xã Bình Hưng": [
      "Xã Bình Hưng"
    ]
  },
  "Nhà Bè": {
    "Thị trấn Nhà Bè": [
      "Xã Nhà Bè"
    ],
    "Xã Phú Xuân": [
      "Xã Nhà Bè"
    ],
    "Xã Phước Kiển": [
      "Xã Nhà Bè"
    ],
    "Xã Phước Lộc": [
      "Xã Nhà Bè"
    ],
    "Xã Nhơn Đức": [
      "Xã Hiệp Phước"
    ],
    "Xã Long Thới": [
      "Xã Hiệp Phước"
    ],
    "Xã Hiệp Phước": [
      "Xã Hiệp Phước"
    ]
  },
  "Hóc Môn": {
    "Xã Thới Tam Thôn": [
      "Xã Đông Thạnh"
    ],
    "Xã Nhị Bình": [
      "Xã Đông Thạnh"
    ],
    "Xã Đông Thạnh": [
      "Xã Đông Thạnh"
    ],
    "Xã Tân Hiệp": [
      "Xã Hóc Môn"
    ],
    "Xã Tân Xuân": [
      "Xã Hóc Môn"
    ],
    "Thị trấn Hóc Môn": [
      "Xã Hóc Môn"
    ],
    "Xã Tân Thới Nhì": [
      "Xã Xuân Thới Sơn"
    ],
    "Xã Xuân Thới Đông": [
      "Xã Xuân Thới Sơn"
    ],
    "Xã Xuân Thới Sơn": [
      "Xã Xuân Thới Sơn"
    ],
    "Xã Xuân Thới Thượng": [
      "Xã Bà Điểm"
    ],
    "Xã Trung Chánh": [
      "Xã Bà Điểm"
    ],
    "Xã Bà Điểm": [
      "Xã Bà Điểm"
    ]
  },
  "Củ Chi": {
    "Xã Tân Phú Trung": [
      "Xã Củ Chi"
    ],
    "Xã Tân Thông Hội": [
      "Xã Củ Chi"
    ],
    "Xã Phước Vĩnh An": [
      "Xã Củ Chi"
    ],
    "Thị trấn Củ Chi": [
      "Xã Tân An Hội"
    ],
    "Xã Phước Hiệp": [
      "Xã Tân An Hội"
    ],
    "Xã Tân An Hội": [
      "Xã Tân An Hội"
    ],
    "Xã Trung Lập Thượng": [
      "Xã Thái Mỹ"
    ],
    "Xã Phước Thạnh": [
      "Xã Thái Mỹ"
    ],
    "Xã Thái Mỹ": [
      "Xã Thái Mỹ"
    ],
    "Xã Phú Mỹ Hưng": [
      "Xã An Nhơn Tây"
    ],
    "Xã An Phú": [
      "Xã An Nhơn Tây"
    ],
    "Xã An Nhơn Tây": [
      "Xã An Nhơn Tây"
    ],
    "Xã Phạm Văn Cội": [
      "Xã Nhuận Đức"
    ],
    "Xã Trung Lập Hạ": [
      "Xã Nhuận Đức"
    ],
    "Xã Nhuận Đức": [
      "Xã Nhuận Đức"
    ],
    "Xã Tân Thạnh Tây": [
      "Xã Phú Hòa Đông"
    ],
    "Xã Tân Thạnh Đông": [
      "Xã Phú Hòa Đông"
    ],
    "Xã Phú Hòa Đông": [
      "Xã Phú Hòa Đông"
    ],
    "Xã Bình Mỹ": [
      "Xã Bình Mỹ"
    ],
    "Xã Hòa Phú": [
      "Xã Bình Mỹ"
    ],
    "Xã Trung An": [
      "Xã Bình Mỹ"
    ]
  },
  "Cần Giờ": {
    "Xã Tam Thôn Hiệp": [
      "Xã Bình Khánh"
    ],
    "Xã Bình Khánh": [
      "Xã Bình Khánh"
    ],
    "Xã An Thới Đông": [
      "Xã Bình Khánh",
      "Xã An Thới Đông"
    ],
    "Xã Lý Nhơn": [
      "Xã An Thới Đông"
    ],
    "Xã Long Hòa": [
      "Xã Cần Giờ"
    ],
    "Thị trấn Cần Thạnh": [
      "Xã Cần Giờ"
    ],
    "Xã Thạnh An": [
      "Xã Thạnh An"
    ]
  }
};

export function getLegacyWards(district: string): string[] {
  return Object.keys(LEGACY_WARDS[district] ?? {}).sort((a, b) =>
    a.localeCompare(b, "vi", { numeric: true })
  );
}

export function getCurrentWardOptions(district: string, legacyWard: string): string[] {
  const supported = getWards(district);
  return (LEGACY_WARDS[district]?.[legacyWard] ?? []).filter(ward =>
    supported.includes(ward)
  );
}
