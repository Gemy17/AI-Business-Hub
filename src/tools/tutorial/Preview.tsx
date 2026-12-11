/** The picture on Tutorial AI's About page: how a tutorial looks on a website. */
export function TutorialPreview() {
  return (
    <div className="relative aspect-[4/3] select-none overflow-hidden bg-[#f4f4f2] text-[11px] text-[#222]" aria-label="Example of a tutorial on a website">
      <div className="flex items-center gap-3 bg-white px-5 py-3 shadow-sm">
        <span className="h-5 w-5 rounded-md bg-[#222]" /><span className="font-semibold">Your website</span>
        <span className="ml-auto flex gap-4 text-[#666]"><span>Home</span><span>Jobs</span><span>Messages</span></span>
      </div>
      <div className="grid grid-cols-3 gap-3 p-5">
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-16 rounded-xl bg-white shadow-sm" />)}
      </div>
      {/* dim, with a hole over "Jobs" */}
      <div className="absolute right-[86px] top-[5px] h-[34px] w-[54px] rounded-full" style={{ boxShadow: '0 0 0 2000px rgba(0,0,0,.55)' }}>
        <div className="absolute -inset-1.5 animate-ping rounded-full border-[3px] border-accent opacity-60" />
        <div className="absolute -inset-1.5 rounded-full border-[3px] border-accent" />
      </div>
      <span className="absolute right-[100px] top-[15px] font-medium text-[#666]">Jobs</span>
      <div className="absolute right-6 top-[64px] flex items-end gap-2.5">
        <div className="grid h-14 w-14 place-items-center rounded-full bg-accent text-[22px] shadow-pop">🙂</div>
        <div className="w-[230px] rounded-2xl bg-white p-3.5 shadow-pop">
          <p className="text-[10.5px] font-semibold text-accent">Sunny</p>
          <p className="text-[13px] font-bold">Find your first job</p>
          <p className="mt-1 leading-snug text-[#555]">Tap Jobs to see jobs near you. You can apply in two taps.</p>
          <div className="mt-2.5 flex items-center"><span className="mr-auto text-[#999]">2 of 6</span><span className="rounded-full bg-accent px-3 py-1 font-semibold text-accent-ink">Next</span></div>
        </div>
      </div>
      <span className="absolute left-4 top-[58px] rounded-full bg-white px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wide text-[#777]">Example</span>
    </div>
  )
}
