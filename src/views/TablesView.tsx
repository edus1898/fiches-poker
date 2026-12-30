import React, { useMemo, useState } from 'react';
import { Shuffle, ArrowRightLeft, Trophy, Users } from 'lucide-react';
import { computeBalanceRecommendation, countTablePlayers } from '../engine/seating';
import { usePokerStore } from '../store/usePokerStore';
import { InitialsAvatar, Pill } from '../components/ui';

interface TablesViewProps {
  onToast: (msg: string) => void;
}

export const TablesView: React.FC<TablesViewProps> = ({ onToast }) => {
  const tournament = usePokerStore((s) => s.tournament);
  const redrawAllSeats = usePokerStore((s) => s.redrawAllSeats);
  const applyBalanceRecommendation = usePokerStore((s) => s.applyBalanceRecommendation);
  const swapTableSeats = usePokerStore((s) => s.swapTableSeats);
  const setMaxSeatsPerTable = usePokerStore((s) => s.setMaxSeatsPerTable);

  const [selectedSeat, setSelectedSeat] = useState<{ tableNumber: number; seatNumber: number } | null>(null);

  const playerMap = useMemo(
    () => new Map(tournament.players.map((p) => [p.id, p])),
    [tournament.players],
  );

  const activeCount = tournament.players.filter((p) => p.status === 'active').length;
  const recommendation = useMemo(
    () =>
      computeBalanceRecommendation(
        tournament.tables,
        tournament.players,
        tournament.config.maxSeatsPerTable,
      ),
    [tournament.tables, tournament.players, tournament.config.maxSeatsPerTable],
  );

  const isFinalTable = tournament.tables.length === 1 && activeCount > 1;

  const handleSeatClick = (tableNumber: number, seatNumber: number) => {
    if (!selectedSeat) {
      setSelectedSeat({ tableNumber, seatNumber });
      return;
    }
    if (selectedSeat.tableNumber === tableNumber && selectedSeat.seatNumber === seatNumber) {
      setSelectedSeat(null);
      return;
    }
    swapTableSeats(selectedSeat, { tableNumber, seatNumber });
    setSelectedSeat(null);
    onToast('Posti aggiornati!');
  };

  return (
    <div className="px-4 pt-2 pb-nav space-y-4 max-w-lg mx-auto">
      {/* Top Bar */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 bg-[#182320] border border-white/[0.08] rounded-2xl px-3 py-2">
          <Users className="w-3.5 h-3.5 text-[#94A8A1]" />
          <select
            value={tournament.config.maxSeatsPerTable}
            onChange={(e) => {
              setMaxSeatsPerTable(Number(e.target.value));
              onToast('Tavoli ridisegnati!');
            }}
            className="bg-transparent text-xs font-bold text-[#F4F7F5] focus:outline-none"
          >
            {[6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n} className="bg-[#111917]">
                {n} max/tavolo
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={() => {
            redrawAllSeats();
            setSelectedSeat(null);
            onToast('Posti sorteggiati casualmente!');
          }}
          className="ml-auto px-4 py-2 rounded-2xl bg-[#10B981] text-[#051B14] font-bold text-xs flex items-center gap-1.5 active:scale-95 transition"
        >
          <Shuffle className="w-3.5 h-3.5" /> Sorteggia Posti
        </button>
      </div>

      {/* Balance / Break Alert */}
      {recommendation && (
        <div className="rounded-2xl bg-[#F59E0B]/12 border border-[#F59E0B]/40 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#FDE68A]">
              <ArrowRightLeft className="w-4 h-4 shrink-0" />
              {recommendation.type === 'break_table'
                ? `Chiudi il Tavolo ${recommendation.sourceTableNumber}!`
                : 'Bilanciamento Tavoli Consigliato'}
            </div>
          </div>
          <div className="space-y-1">
            {recommendation.moves.map((m) => (
              <div
                key={`${m.playerId}-${m.toTable}-${m.toSeat}`}
                className="text-xs bg-black/30 rounded-xl px-3 py-2 flex items-center justify-between"
              >
                <span className="font-bold text-white">{m.playerName}</span>
                <span className="text-[#FCD34D] tabular-nums font-semibold">
                  T{m.fromTable} P{m.fromSeat} → T{m.toTable} P{m.toSeat}
                </span>
              </div>
            ))}
          </div>
          <button
            onClick={() => {
              applyBalanceRecommendation();
              onToast('Spostamenti applicati!');
            }}
            className="w-full py-2.5 rounded-xl bg-[#F59E0B] text-[#1D1202] text-xs font-extrabold active:scale-[0.98] transition"
          >
            Applica Spostamenti
          </button>
        </div>
      )}

      {/* Hint */}
      <p className="text-[11px] text-[#94A8A1] text-center">
        {selectedSeat
          ? `Selezionato T${selectedSeat.tableNumber} · P${selectedSeat.seatNumber} — tocca un altro posto per scambiare o spostare`
          : 'Tocca due posti qualsiasi per spostare o scambiare giocatori'}
      </p>

      {/* Table Cards */}
      <div className="space-y-4">
        {tournament.tables.map((table) => {
          const count = countTablePlayers(table);
          return (
            <div
              key={table.id}
              className={`rounded-3xl p-4 space-y-3 border ${
                isFinalTable ? 'felt-table border-[#E8BE67]/50' : 'felt-table border-[#E8BE67]/20'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {isFinalTable && <Trophy className="w-4 h-4 text-[#E8BE67]" />}
                  <h3 className="text-sm font-extrabold tracking-wide uppercase text-[#F7DC94]">
                    {isFinalTable ? 'Tavolo Finale' : `Tavolo ${table.tableNumber}`}
                  </h3>
                </div>
                <Pill tone={isFinalTable ? 'gold' : 'emerald'}>
                  {count}/{table.seats.length}
                </Pill>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {table.seats.map((seat) => {
                  const player = seat.playerId ? playerMap.get(seat.playerId) : undefined;
                  const isSelected =
                    selectedSeat?.tableNumber === table.tableNumber &&
                    selectedSeat?.seatNumber === seat.seatNumber;

                  return (
                    <button
                      key={seat.seatNumber}
                      onClick={() => handleSeatClick(table.tableNumber, seat.seatNumber)}
                      className={`rounded-2xl p-2 flex flex-col items-center justify-center gap-1 min-h-[70px] border transition active:scale-95 ${
                        isSelected
                          ? 'bg-[#E8BE67]/25 border-[#E8BE67] ring-2 ring-[#E8BE67]/50'
                          : player
                            ? 'bg-black/40 border-white/15'
                            : 'bg-black/20 border-dashed border-white/15 text-[#62756F]'
                      }`}
                    >
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#94A8A1] tabular-nums">
                        P{seat.seatNumber}
                      </span>
                      {player ? (
                        <>
                          <InitialsAvatar name={player.name} size="sm" gold={isFinalTable} />
                          <span className="text-[11px] font-bold text-[#F4F7F5] max-w-full truncate px-0.5">
                            {player.name}
                          </span>
                        </>
                      ) : (
                        <span className="text-[10px]">Libero</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
