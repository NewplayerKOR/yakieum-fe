import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { Route, Routes } from 'react-router';

interface HealthResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    status: string;
    service: string;
  };
}

/** 백엔드 헬스체크 엔드포인트(/api/health) 호출 */
async function fetchHealth(): Promise<HealthResponse> {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
  const { data } = await axios.get<HealthResponse>(`${apiBaseUrl}/health`);
  return data;
}

function HomePage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
  });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#FAF9F6] px-4 text-[#0F172A]">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-[#0F766E]">필로그 (phill-log)</h1>
        <p className="mt-2 text-base text-slate-600">
          복약 알림 및 다중 프로필 관리 서비스 초기 환경
        </p>

        <div className="mt-6 rounded-xl bg-slate-50 p-4 text-sm">
          <div className="font-medium text-slate-700">백엔드 연결 상태 (/api/health)</div>
          {isLoading && <p className="mt-1 text-slate-500">확인 중...</p>}
          {isError && (
            <p className="mt-1 font-medium text-red-600">
              연결 실패 (로컬 백엔드 실행 여부를 확인하세요)
            </p>
          )}
          {data && (
            <p className="mt-1 font-medium text-[#0F766E]">
              {data.data.status} ({data.data.service})
            </p>
          )}
        </div>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
    </Routes>
  );
}
