/*
 * From Uiverse.io by DipeshPun91 - https://uiverse.io/DipeshPun91/curvy-termite-76
 * MIT License, Copyright (c) DipeshPun91 (Dipesh Pun)
 */
interface ProfileCardProps {
  username: string
  role: string
  onProfileClick?: () => void
  onSystemClick?: () => void
  onLogout: () => void
  showSystemLink?: boolean
}

export default function ProfileCard({
  username,
  role,
  onProfileClick,
  onSystemClick,
  onLogout,
  showSystemLink = false,
}: ProfileCardProps) {
  return (
    <div className="max-w-xs w-full bg-white border border-gray-200 rounded-xl overflow-hidden shadow-[0_10px_25px_-5px_rgba(0,0,0,0.05),0_8px_10px_-6px_rgba(0,0,0,0.04)] hover:shadow-[0_20px_25px_-5px_rgba(0,0,0,0.08),0_15px_15px_-6px_rgba(0,0,0,0.06)] transition-all duration-300">
      <div className="px-4 py-4 border-b border-gray-200 bg-gradient-to-r from-blue-700 to-blue-600">
        <p className="text-xs font-medium text-blue-200 uppercase tracking-wider">
          Đang đăng nhập
        </p>
        <div className="flex items-center mt-1">
          <div className="bg-blue-100 text-blue-600 rounded-full w-8 h-8 flex items-center justify-center mr-2 shrink-0">
            <svg fill="currentColor" viewBox="0 0 20 20" className="h-4 w-4" xmlns="http://www.w3.org/2000/svg">
              <path clipRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" fillRule="evenodd" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-white truncate">{username || 'admin'}</p>
            <p className="text-[11px] text-blue-200 truncate">{role || 'super_admin'}</p>
          </div>
        </div>
      </div>

      <div className="py-1.5">
        {onProfileClick && (
          <button
            type="button"
            onClick={onProfileClick}
            className="w-full text-left group relative flex items-center px-4 py-2.5 text-sm text-gray-700 hover:bg-blue-50 transition-all duration-200 cursor-pointer"
          >
            <div className="absolute left-0 top-0 h-full w-1 bg-blue-500 rounded-r opacity-0 group-hover:opacity-100 transition-all duration-200 group-hover:scale-y-100 scale-y-80" />
            <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center mr-3 group-hover:bg-blue-200 transition-colors duration-200">
              <svg fill="currentColor" viewBox="0 0 20 20" className="h-5 w-5 text-blue-600 group-hover:text-[#2b6cb0]" xmlns="http://www.w3.org/2000/svg">
                <path clipRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" fillRule="evenodd" />
              </svg>
            </div>
            <span className="font-medium text-gray-700 group-hover:text-[#1a365d]">Tài khoản</span>
            <svg fill="currentColor" viewBox="0 0 20 20" className="h-3 w-3 text-gray-400 ml-auto group-hover:text-[#2b6cb0]" xmlns="http://www.w3.org/2000/svg">
              <path clipRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" fillRule="evenodd" />
            </svg>
          </button>
        )}

        {showSystemLink && onSystemClick && (
          <button
            type="button"
            onClick={onSystemClick}
            className="w-full text-left group relative flex items-center px-4 py-2.5 text-sm text-gray-700 hover:bg-blue-50 transition-all duration-200 cursor-pointer"
          >
            <div className="absolute left-0 top-0 h-full w-1 bg-blue-600 rounded-r opacity-0 group-hover:opacity-100 transition-all duration-200 group-hover:scale-y-100 scale-y-80" />
            <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center mr-3 group-hover:bg-blue-200 transition-colors duration-200">
              <svg fill="currentColor" viewBox="0 0 20 20" className="h-5 w-5 text-blue-600 group-hover:text-[#2b6cb0]" xmlns="http://www.w3.org/2000/svg">
                <path clipRule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" fillRule="evenodd" />
              </svg>
            </div>
            <span className="font-medium text-gray-700 group-hover:text-[#1a365d]">Giám sát Hệ thống</span>
            <svg fill="currentColor" viewBox="0 0 20 20" className="h-3 w-3 text-gray-400 ml-auto group-hover:text-[#2b6cb0]" xmlns="http://www.w3.org/2000/svg">
              <path clipRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" fillRule="evenodd" />
            </svg>
          </button>
        )}

        <button
          type="button"
          onClick={onLogout}
          className="w-full text-left group relative flex items-center px-4 py-2.5 text-sm text-gray-700 hover:bg-red-50 transition-all duration-200 cursor-pointer"
        >
          <div className="absolute left-0 top-0 h-full w-1 bg-red-500 rounded-r opacity-0 group-hover:opacity-100 transition-all duration-200 group-hover:scale-y-100 scale-y-80" />
          <div className="w-8 h-8 rounded-lg bg-red-100 flex items-center justify-center mr-3 group-hover:bg-red-200 transition-colors duration-200">
            <svg fill="currentColor" viewBox="0 0 20 20" className="h-5 w-5 text-red-500 group-hover:text-red-600" xmlns="http://www.w3.org/2000/svg">
              <path clipRule="evenodd" d="M3 3a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm10.293 9.293a1 1 0 001.414 1.414l3-3a1 1 0 000-1.414l-3-3a1 1 0 10-1.414 1.414L14.586 9H7a1 1 0 100 2h7.586l-1.293 1.293z" fillRule="evenodd" />
            </svg>
          </div>
          <span className="font-medium text-gray-700 group-hover:text-red-600">Đăng xuất</span>
          <svg fill="currentColor" viewBox="0 0 20 20" className="h-3 w-3 text-gray-400 ml-auto group-hover:text-red-500" xmlns="http://www.w3.org/2000/svg">
            <path clipRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" fillRule="evenodd" />
          </svg>
        </button>
      </div>
    </div>
  )
}
