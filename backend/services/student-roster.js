import readXlsxFile from 'read-excel-file/node';
import { httpError } from '../middlewares/error.js';

const MAX_ROWS = 10000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const normalizeHeader = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const normalizeName = value => String(value ?? '').trim().replace(/\s+/g, ' ');
export const normalizeRosterKey = value => normalizeName(value).toLocaleLowerCase('en-US');
const cellText = value => String(value ?? '').replace(/^\uFEFF/, '').trim();

const headerAliases = {
  name: ['name', 'studentname'],
  studentNumber: ['studentnumber', 'studentno', 'studentid'],
  email: ['email', 'emailaddress'],
  residence: ['residence', 'residencename', 'property', 'propertyname'],
  room: ['room', 'roomnumber', 'allocatedroom', 'allocatedroomnumber'],
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      row.push(field);
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      field = '';
      if (character === '\r' && text[index + 1] === '\n') index++;
    } else {
      field += character;
    }
  }
  if (quoted) throw httpError(400, 'The CSV file contains an unterminated quoted value');
  if (field.length || row.length) {
    row.push(field);
    if (row.some(value => value.trim())) rows.push(row);
  }
  return rows;
}

export async function parseStudentRoster(buffer, contentType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
    throw httpError(400, 'Upload a non-empty spreadsheet smaller than 5 MB');
  }

  const mediaType = String(contentType || '').split(';')[0].trim().toLowerCase();
  let rows;
  try {
    if (mediaType === 'text/csv') {
      rows = parseCsv(buffer.toString('utf8'));
    } else if (mediaType === XLSX_TYPE) {
      const sheets = await readXlsxFile(buffer);
      rows = sheets?.[0]?.data || sheets;
    } else {
      throw httpError(415, 'Upload a CSV or Excel .xlsx spreadsheet');
    }
  } catch (error) {
    if (error.status) throw error;
    throw httpError(400, 'The spreadsheet could not be read. Check the file format and try again');
  }

  if (!Array.isArray(rows) || rows.length < 2) throw httpError(400, 'The spreadsheet must contain a header and at least one student');
  if (rows.length > MAX_ROWS + 1) throw httpError(400, `The spreadsheet may contain at most ${MAX_ROWS} student rows`);

  const headerCells = rows[0].map(cellText);
  const columns = {};
  for (const [field, aliases] of Object.entries(headerAliases)) {
    columns[field] = headerCells.findIndex(value => aliases.includes(normalizeHeader(value)));
    if (columns[field] < 0) {
      throw httpError(400, 'Required columns: Name, Student Number, Email, Residence, and Room Number');
    }
  }

  const records = [];
  const seenStudents = new Set();
  const seenEmails = new Set();
  const seenRooms = new Set();
  rows.slice(1).forEach((row, index) => {
    const rowNumber = index + 2;
    const record = Object.fromEntries(
      Object.entries(columns).map(([field, column]) => [field, normalizeName(cellText(row[column]))])
    );
    if (Object.values(record).every(value => !value)) return;
    if (Object.values(record).some(value => !value)) {
      throw httpError(400, `Row ${rowNumber} is incomplete`);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)) {
      throw httpError(400, `Row ${rowNumber} has an invalid email address`);
    }
    if (record.studentNumber.length > 100 || record.email.length > 320 || record.name.length > 255 || record.residence.length > 255 || record.room.length > 100) {
      throw httpError(400, `Row ${rowNumber} contains a value that is too long`);
    }
    record.studentNumber = record.studentNumber.toLocaleUpperCase('en-US');
    record.email = record.email.toLocaleLowerCase('en-US');
    const studentKey = record.studentNumber;
    const roomKey = `${normalizeRosterKey(record.residence)}|${normalizeRosterKey(record.room)}`;
    if (seenStudents.has(studentKey)) throw httpError(400, `Student number is duplicated in row ${rowNumber}`);
    if (seenEmails.has(record.email)) throw httpError(400, `Email is duplicated in row ${rowNumber}`);
    if (seenRooms.has(roomKey)) throw httpError(400, `Room allocation is duplicated in row ${rowNumber}`);
    seenStudents.add(studentKey);
    seenEmails.add(record.email);
    seenRooms.add(roomKey);
    records.push(record);
  });
  if (!records.length) throw httpError(400, 'The spreadsheet contains no student records');
  return records;
}

export { XLSX_TYPE };
