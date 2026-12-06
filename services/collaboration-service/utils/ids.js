import crypto from "crypto";

// No 0/o/1/l/i to keep room IDs easy to read and type.
const ROOM_ID_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

const randomString = (length, alphabet) => {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return result;
};

// Example: "k7dm-x2pq-9hzt"
export const generateRoomId = () => {
  return [randomString(4, ROOM_ID_ALPHABET), randomString(4, ROOM_ID_ALPHABET), randomString(4, ROOM_ID_ALPHABET)].join("-");
};

// Long random secret used in invitation links.
export const generateInviteCode = () => crypto.randomBytes(12).toString("base64url");
