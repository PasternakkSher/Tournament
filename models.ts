import mongoose, { Schema, model, Document, Types } from 'mongoose';

// ================== Интерфейсы ==================
export interface IUser extends Document {
    username: string;
    rating: number;
    wins: number;
    losses: number;
}

export interface IMatch extends Document {
    tournamentId: Types.ObjectId;
    player1: Types.ObjectId;
    player2: Types.ObjectId;
    winner: Types.ObjectId | null;
    status: 'pending' | 'finished';
}

export interface ITournament extends Document {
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
export const User = model<IUser>('User', userSchema);
export const Match = model<IMatch>('Match', matchSchema);
export const Tournament = model<ITournament>('Tournament', tournamentSchema);
