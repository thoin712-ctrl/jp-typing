import { useEffect, useState } from 'react'
import { Pause, Play, Repeat2, Square } from 'lucide-react'

export default function PracticeControls({
  eligibleCount,
  playlists,
  latestPlaylistId,
  autoplayStatus,
  autoplayIndex,
  autoplayLength,
  repeat,
  onStartPractice,
  onStartAutoplay,
  onPauseAutoplay,
  onResumeAutoplay,
  onStopAutoplay,
  onToggleRepeat,
  onReplayPlaylist,
  onReplayPracticePlaylist,
}) {
  const [count, setCount] = useState('20')
  const [selectedPlaylistId, setSelectedPlaylistId] = useState('')

  useEffect(() => {
    if (latestPlaylistId) setSelectedPlaylistId(latestPlaylistId)
  }, [latestPlaylistId])

  const selectedPlaylist = playlists.find((playlist) => playlist.id === selectedPlaylistId) || playlists[0]
  const requestedCount = Number(count)
  const canStart = Number.isInteger(requestedCount) && requestedCount > 0 && requestedCount <= eligibleCount
  const playing = autoplayStatus === 'playing'
  const paused = autoplayStatus === 'paused'

  return (
    <section className="practice-controls" aria-label="Thiết lập lượt học">
      <div className="practice-count-control">
        <label htmlFor="practice-count">SỐ TỪ MUỐN GÕ</label>
        <input
          id="practice-count"
          type="number"
          min="1"
          max={eligibleCount}
          value={count}
          onChange={(event) => setCount(event.target.value)}
          aria-describedby="practice-count-help"
        />
        <button className="practice-control-button primary" disabled={!canStart} onClick={() => onStartPractice(requestedCount)}>
          Bắt đầu lượt
        </button>
        <span id="practice-count-help" className="practice-control-help">
          Chọn ngẫu nhiên, không lặp, trong {eligibleCount.toLocaleString('vi-VN')} mục đang lọc.
        </span>
      </div>
      <div className="autoplay-controls">
        <span className="practice-control-label">TỰ ĐỘNG ĐỌC</span>
        {playing || paused
          ? <>
            <span className="autoplay-position">{autoplayIndex + 1}/{autoplayLength}</span>
            {playing
              ? <button className="practice-control-button" onClick={onPauseAutoplay}><Pause size={14} /> Tạm dừng</button>
              : <button className="practice-control-button" onClick={onResumeAutoplay}><Play size={14} /> Tiếp tục</button>}
            <button className="practice-control-button" onClick={onStopAutoplay}><Square size={13} /> Dừng</button>
          </>
          : <button className="practice-control-button primary" disabled={!eligibleCount} onClick={onStartAutoplay}><Play size={14} /> Phát ngẫu nhiên</button>}
        <button
          className={`practice-control-button repeat-toggle ${repeat ? 'is-active' : ''}`}
          aria-pressed={repeat}
          onClick={onToggleRepeat}
          title={repeat ? 'Đang lặp lại cả danh sách' : 'Không lặp danh sách'}
        ><Repeat2 size={14} /> Lặp</button>
        {playlists.length > 0 && (
          <div className="saved-playlists">
            <select
              aria-label="Thứ tự đã lưu"
              value={selectedPlaylist?.id || ''}
              onChange={(event) => setSelectedPlaylistId(event.target.value)}
            >
              {playlists.map((playlist) => (
                <option key={playlist.id} value={playlist.id}>
                  {new Date(playlist.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })} · {playlist.wordIds.length} mục
                </option>
              ))}
            </select>
            <button className="practice-control-button" disabled={!selectedPlaylist} onClick={() => selectedPlaylist && onReplayPlaylist(selectedPlaylist)}>
              Phát lại
            </button>
            <button className="practice-control-button" disabled={!selectedPlaylist} onClick={() => selectedPlaylist && onReplayPracticePlaylist(selectedPlaylist)}>
              Luyện lại
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
