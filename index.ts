import mongoose, { Types, Schema, model, Document } from 'mongoose';
import express from 'express';
import bodyParser from 'body-parser';

const app = express();
app.use(bodyParser.json());

// ================== Интерфейсы ==================
interface IUser extends Document {
    username: string;
    rating: number;
    wins: number;
    losses: number;
}

interface IMatch extends Document {
    tournamentId: Types.ObjectId;
    player1: Types.ObjectId;
    player2: Types.ObjectId;
    winner: Types.ObjectId | null;
    status: 'pending' | 'finished';
}

interface ITournament extends Document {
    name: string;
    status: 'pending' | 'running' | 'finished';
    participants: Types.ObjectId[];
    matches: Types.ObjectId[];
    winners: Types.ObjectId[];
}

// ================== Схемы ==================
const userSchema = new Schema<IUser>({
    username: { type: String, required: true },
    rating: { type: Number, default: 1000 },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
});

const matchSchema = new Schema<IMatch>({
    tournamentId: { type: Schema.Types.ObjectId, ref: 'Tournament', required: true },
    player1: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    player2: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    winner: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: ['pending', 'finished'], default: 'pending' },
});

const tournamentSchema = new Schema<ITournament>({
    name: { type: String, required: true },
    status: { type: String, enum: ['pending', 'running', 'finished'], default: 'pending' },
    participants: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    matches: { type: [Schema.Types.ObjectId], ref: 'Match', default: [] },
    winners: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
});

// ================== Модели ==================
const User = model<IUser>('User', userSchema);
const Match = model<IMatch>('Match', matchSchema);
const Tournament = model<ITournament>('Tournament', tournamentSchema);

// ================== Функции ==================
async function createUser(username: string) {
    return await User.create({ username });
}

async function createTournament(name: string, participantIds: Types.ObjectId[]) {
    return await Tournament.create({ name, participants: participantIds });
}

async function startTournament(tournamentId: string) {
    const tournament = await Tournament.findById(tournamentId);
    if (!tournament) throw new Error('Tournament not found');

    tournament.status = 'running';
    const matches: Types.ObjectId[] = [];

    for (let i = 0; i < tournament.participants.length; i += 2) {
        if (tournament.participants[i + 1]) {
            const match = await Match.create({
                tournamentId: tournament._id,
                player1: tournament.participants[i],
                player2: tournament.participants[i + 1],
            });
            matches.push(match._id);
        } else {
            tournament.winners.push(tournament.participants[i]);
        }
    }

    tournament.matches = matches;
    await tournament.save();
    return tournament;
}

async function playMatch(matchId: string) {
    const match = await Match.findById(matchId);
    if (!match) throw new Error('Match not found');
    if (match.status === 'finished') return match;

    match.winner = Math.random() > 0.5 ? match.player1 : match.player2;
    match.status = 'finished';
    await match.save();

    const loser = match.winner.equals(match.player1) ? match.player2 : match.player1;

    await User.findByIdAndUpdate(match.winner, { $inc: { wins: 1, rating: 10 } });
    await User.findByIdAndUpdate(loser, { $inc: { losses: 1, rating: -5 } });

    const tournament = await Tournament.findById(match.tournamentId);
    if (!tournament) throw new Error('Tournament not found');

    tournament.winners.push(match.winner);
    await tournament.save();

    const allMatches = await Match.find({ tournamentId: tournament._id });
    const unfinished = allMatches.filter(m => m.status !== 'finished');

    if (unfinished.length === 0) {
        if (tournament.winners.length > 1) {
            const nextRoundParticipants = tournament.winners;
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

    return match;
}

async function getTournament(tournamentId: string) {
    const tournament = await Tournament.findById(tournamentId).lean();
    if (!tournament) throw new Error('Tournament not found');

    const matches = await Match.find({ tournamentId }).lean();
    return { ...tournament, matches };
}

// ================== Express API ==================
app.post('/users', async (req, res) => {
    try {
        if (!req.body.username) {
            return res.status(400).json({ error: 'Username is required' });
        }
        const user = await createUser(req.body.username);
        res.json(user);
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

app.post('/tournaments', async (req, res) => {
    try {
        if (!req.body.name || !Array.isArray(req.body.participants)) {
            return res.status(400).json({ error: 'Name and participants are required' });
        }

        const participantIds: Types.ObjectId[] = [];
        for (const id of req.body.participants) {
            if (!Types.ObjectId.isValid(id)) {
                return res.status(400).json({ error: `Invalid participant id: ${id}` });
            }
            participantIds.push(new Types.ObjectId(id));
        }

        const tournament = await createTournament(req.body.name, participantIds);
        res.json(tournament);
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

app.post('/tournaments/:id/start', async (req, res) => {
    try {
        if (!Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid tournament id' });
        }
        const tournament = await startTournament(req.params.id);
        res.json(tournament);
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

app.post('/matches/:id/play', async (req, res) => {
    try {
        if (!Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid match id' });
        }
        const match = await playMatch(req.params.id);
        res.json(match);
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

app.get('/tournaments/:id', async (req, res) => {
    try {
        if (!Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ error: 'Invalid tournament id' });
        }
        const tournament = await getTournament(req.params.id);
        res.json(tournament);
    } catch (err: any) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

// ================== Подключение к MongoDB и запуск сервера ==================
mongoose.connect('mongodb://127.0.0.1:27017/tournament')
    .then(() => {
        console.log('MongoDB connected');
        app.listen(3000, () => console.log('Server running on http://localhost:3000'));
    })
    .catch(err => console.error(err));
