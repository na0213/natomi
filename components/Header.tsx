'use client';
import Image from 'next/image';
import { Fragment, useState } from 'react';
import { ArrowLeftRight, Menu, X } from 'lucide-react';

interface HeaderProps {
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  /** メニューの並び（セクションの並び順に合わせる）。省略時は About / Skills / Works */
  order?: string[];
  onSwap?: () => void;
}

const baseTabs = [
  { id: 'about', label: 'About' },
  { id: 'skills', label: 'Skills' },
  { id: 'works', label: 'Works' },
];

export default function Header({ activeSection, onNavigate, order, onSwap }: HeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const tabs = order ? order.flatMap((id) => baseTabs.filter((t) => t.id === id)) : baseTabs;

  const handleNavigate = (id: string) => {
    onNavigate(id);
    setIsMenuOpen(false); // メニューを閉じる
  };

  return (
    <header className="bg-white shadow-sm fixed top-0 left-0 right-0 z-50">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          {/* ロゴ（TOPリンク付き、左端に寄せる） */}
          <button
            onClick={() => handleNavigate('top')}
            aria-label="トップページへ"
            className="flex items-center space-x-2 focus-visible:outline-[#087f86]"
          >
            <Image
              src="/natomi.png"
              alt="logo"
              width={40}
              height={40}
              className="h-10 w-10"
            />
          </button>

          <nav
            aria-label="セクション"
            className={onSwap ? 'flex items-center gap-2 sm:gap-5' : 'hidden md:flex space-x-8'}
          >
            {tabs.map((tab, index) => (
              <Fragment key={index}>
                {onSwap && index === 2 && (
                  <button
                    type="button"
                    onClick={onSwap}
                    className="grid size-9 place-items-center rounded-full bg-[#e5f6f5] text-[#087f86] hover:bg-[#d0efee]"
                    aria-label="About と Skills の順番を入れ替える"
                    title="About と Skills の順番を入れ替える"
                  >
                    <ArrowLeftRight size={17} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleNavigate(tab.id)}
                  aria-current={activeSection === tab.id ? 'location' : undefined}
                  className={onSwap
                    ? 'h-10 border-b-2 border-transparent px-1 text-[13px] font-semibold hover:text-[#087f86] aria-[current]:border-[#08aeb8] aria-[current]:text-[#087f86] sm:text-sm'
                    : `nav-tab px-1 pb-2 text-sm font-medium transition-colors border-b-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3be7ed]/40 ${
                        activeSection === tab.id
                          ? 'text-[#3be7ed] border-[#3be7ed]'
                          : 'text-[#333] border-transparent hover:text-[#3be7ed] hover:border-[#3be7ed]'
                      }`
                  }
                >
                  {tab.label}
                </button>
              </Fragment>
            ))}
          </nav>

          {/* スマホメニューアイコン */}
          {!onSwap && (
            <div className="md:hidden">
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                aria-label="メニューを開く"
              >
                {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
            </div>
          )}
        </div>

        {/* スマホ用メニュー */}
        {isMenuOpen && (
          <nav className="md:hidden mt-4 space-y-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => handleNavigate(tab.id)}
                aria-current={activeSection === tab.id ? 'page' : undefined}
                className={`block w-full text-left px-4 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3be7ed]/40 ${
                  activeSection === tab.id
                    ? 'text-[#3be7ed]'
                    : 'text-[#333] hover:text-[#3be7ed]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
