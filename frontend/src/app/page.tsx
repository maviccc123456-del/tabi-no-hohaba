import { ActionLinks } from "@/components/home/action-links";
import { Greeting } from "@/components/home/greeting";
import { HomeTabs } from "@/components/home/home-tabs";
import { RoomList } from "@/components/home/room-list";
import { TopBar } from "@/components/home/top-bar";

export default function Home() {
  return (
    <main className="min-h-screen bg-dsurface pb-24 md:pb-8">
      <TopBar />

      <div className="mx-auto w-full max-w-[600px] space-y-8 px-4 pt-4">
        <Greeting />

        <ActionLinks />

        <section aria-labelledby="rooms-heading">
          <h2 id="rooms-heading" className="text-[24px] font-bold text-dink">
            参加中の旅
          </h2>
          <div className="mt-4">
            <RoomList />
          </div>
        </section>
      </div>

      <HomeTabs />
    </main>
  );
}
