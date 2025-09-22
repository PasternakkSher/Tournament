import mongoose, { Types } from 'mongoose';
import { User, Match, Tournament, IUser, IMatch, ITournament } from './models'; // предполагаем, что модели вынесены в models.ts

async function main() {
    await mongoose.connect('mongodb://localhost:27017/tournament');
    console.log('MongoDB connected');

    // ================== Создание пользователей ==================
    const usernames = ['Alice', 'Bob', 'Charlie', 'Diana'];
    const users: IUser[] = [];

    for (const name of usernames) {
        const user = await User.create({ username: name });
        users.push(user);
        console.log(`User created: ${user.username} (${user._id})`);
    }

    // ================== Создание турнира ==================
    const participantIds = users.map(u => u._id);
    const tournament = await Tournament.create({ name: 'Championship', participants: participantIds });
    console.log(`Tournament created: ${tournament.name} (${tournament._id})`);

    // ================== Старт турнира ==================
    tournament.status = 'running';
    const matches: Types.ObjectId[] = [];

    for (let i = 0; i < participantIds.length; i += 2) {
        if (participantIds[i + 1]) {
            const match = await Match.create({
                tournamentId: tournament._id,
                player1: participantIds[i],
                player2: participantIds[i + 1],
            });
            matches.push(match._id);
        } else {
            tournament.winners.push(participantIds[i]);
        }
    }
    tournament.matches = matches;
    await tournament.save();

    // ================== Играть все матчи ==================
    let round = 1;
    while (tournament.status !== 'finished') {
        console.log(`\n--- Round ${round} ---`);
        const currentMatches = await Match.find({ tournamentId: tournament._id, status: 'pending' });

        for (const match of currentMatches) {
            match.winner = Math.random() > 0.5 ? match.player1 : match.player2;
            match.status = 'finished';
            await match.save();

            const loser = match.winner.equals(match.player1) ? match.player2 : match.player1;

            await User.findByIdAndUpdate(match.winner, { $inc: { wins: 1, rating: 10 } });
            await User.findByIdAndUpdate(loser, { $inc: { losses: 1, rating: -5 } });

            tournament.winners.push(match.winner);
            console.log(`Match: ${match.player1} vs ${match.player2} → Winner: ${match.winner}`);
        }

        // Проверяем следующий раунд
        const unfinished = await Match.find({ tournamentId: tournament._id, status: 'pending' });
        if (unfinished.length === 0) {
            if (tournament.winners.length > 1) {
                const nextRoundParticipants = [...tournament.winners];
                tournament.winners = [];
                tournament.matches = [];
                const newMatches: Types.ObjectId[] = [];

                for (let i = 0; i < nextRoundParticipants.length; i += 2) {
                    if (nextRoundParticipants[i + 1]) {
                        const newMatch = await Match.create({
                            tournamentId: tournament._id,
                            player1: nextRoundParticipants[i],
                            player2: nextRoundParticipants[i + 1],
                        });
                        newMatches.push(newMatch._id);
                    } else {
                        tournament.winners.push(nextRoundParticipants[i]);
                    }
                }

                tournament.matches = newMatches;
                await tournament.save();
            } else if (tournament.winners.length === 1) {
                tournament.status = 'finished';
                await tournament.save();
            }
        }
        round++;
    }

    // ================== Результаты ==================
    console.log('\n=== Tournament Finished ===');
    const finalWinner = await User.findById(tournament.winners[0]);
    console.log(`🏆 Champion: ${finalWinner?.username} (Rating: ${finalWinner?.rating})`);

    const allUsers = await User.find();
    console.log('\nFinal rankings:');
    for (const user of allUsers) {
        console.log(`${user.username}: Rating ${user.rating}, Wins ${user.wins}, Losses ${user.losses}`);
    }

    await mongoose.disconnect();
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
