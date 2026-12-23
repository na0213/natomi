'use client';
import Image from 'next/image';

export default function Footer({ order = ['about', 'skills', 'works'] }: { order?: string[] }) {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#e6e6e6] text-gray-800 py-10 md:py-12">
      {/* ベース文字サイズを小さめ → 画面が広がるほど少し大きく */}
      <div className="container mx-auto px-4 text-xs sm:text-[13px] md:text-sm lg:text-base">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* ロゴ＆プロフィール */}
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center mb-3">
            <a href="#top" className="flex items-center">
                <Image
                  src="/natomi.png"
                  alt="natomi logo"
                  width={28}
                  height={28}
                  className="h-7 w-7 md:h-8 md:w-8 cursor-pointer hover:opacity-80 transition"
                />
                <h2 className="text-lg md:text-xl font-bold text-[#3be7ed] ms-2"></h2>
              </a>
            </div>
            <p className="text-[#696969] mb-4 leading-relaxed">
              AIを相棒に、わくわくするものをコツコツつくっています。<br />
              大好きな人や動物たちと、楽しく暮らしていくのが目標です。
            </p>
          </div>

          {/* メニュー */}
          <div>
            <h3 className="text-sm md:text-base font-semibold mb-3 md:mb-4">Menu</h3>
            <ul className="space-y-2">
              {order.map((id) => (
                <li key={id}>
                  <a href={`#${id}`} className="text-[#696969] hover:text-[#3be7ed] transition-colors">
                    {id.charAt(0).toUpperCase() + id.slice(1)}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* 連絡先 */}
          <div>
            <h3 className="text-sm md:text-base font-semibold mb-3 md:mb-4">Contact Info</h3>
            <div className="space-y-2 text-[#696969]">
              <div className="flex items-center">
                <i className="ri-mail-line mr-2" />
                <span>info@natomi.work</span>
              </div>
              <div className="flex items-center">
                <i className="ri-map-pin-line mr-2" />
                <span>Japan</span>
              </div>
            </div>
          </div>
        </div>

        {/* 区切り線＋コピーライト（中央配置） */}
        <div className="border-t border-gray-300 mt-8 pt-6">
          <div className="w-full text-center">
            <p className="text-gray-500 text-[11px] sm:text-xs md:text-sm">
              © {currentYear} natomi. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
