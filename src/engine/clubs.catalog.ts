/**
 * Catálogo de clubes reales de Inglaterra, temporada 2026–27 (solo datos: nombres, códigos y colores).
 *
 * Fuentes revisadas el 12-12-2026: composición oficial de cada liga (Premier League, EFL Championship,
 * League One, League Two, National League, National League North y South). Las ligas reales de N2 a N6
 * tienen 24 clubes (N6 son dos ligas regionales de 24); el juego usa 20 por división, así que acá van 20
 * clubes reales de cada una. Los colores son aproximaciones de la camiseta titular.
 *
 * El orden de cada división es el de estatura inicial (el primero, el más grande). El club del usuario
 * ocupa el lugar del #20 de su división. Nada de este archivo cambia fórmulas: solo identidad.
 */
import type { Tier } from './tiers.config';

export interface CatalogClub {
  name: string;
  /** Código de 3 letras (iniciales del escudo y tablas). */
  code: string;
  /** Nombre corto para vistas apretadas. */
  display: string;
  primary: string;
  secondary: string;
}

const c = (name: string, code: string, display: string, primary: string, secondary: string): CatalogClub => ({ name, code, display, primary, secondary });

export const REAL_CLUBS: Record<Tier, readonly CatalogClub[]> = {
  1: [
    c('Arsenal', 'ARS', 'Arsenal', '#EF0107', '#FFFFFF'),
    c('Manchester City', 'MCI', 'Man City', '#6CABDD', '#1C2C5B'),
    c('Liverpool', 'LIV', 'Liverpool', '#C8102E', '#FFFFFF'),
    c('Chelsea', 'CHE', 'Chelsea', '#034694', '#FFFFFF'),
    c('Aston Villa', 'AVL', 'Aston Villa', '#670E36', '#95BFE5'),
    c('Newcastle United', 'NEW', 'Newcastle', '#241F20', '#FFFFFF'),
    c('Tottenham Hotspur', 'TOT', 'Tottenham', '#132257', '#FFFFFF'),
    c('Manchester United', 'MUN', 'Man Utd', '#DA291C', '#000000'),
    c('Brighton & Hove Albion', 'BHA', 'Brighton', '#0057B8', '#FFFFFF'),
    c('Nottingham Forest', 'NFO', 'Nottm Forest', '#DD0000', '#FFFFFF'),
    c('Brentford', 'BRE', 'Brentford', '#E30613', '#FFFFFF'),
    c('Fulham', 'FUL', 'Fulham', '#FFFFFF', '#111111'),
    c('Crystal Palace', 'CRY', 'Crystal Palace', '#1B458F', '#C4122E'),
    c('Bournemouth', 'BOU', 'Bournemouth', '#DA291C', '#000000'),
    c('Everton', 'EVE', 'Everton', '#003399', '#FFFFFF'),
    c('Leeds United', 'LEE', 'Leeds', '#FFCD00', '#1D428A'),
    c('Sunderland', 'SUN', 'Sunderland', '#EB172B', '#FFFFFF'),
    c('Ipswich Town', 'IPS', 'Ipswich', '#3A64A3', '#FFFFFF'),
    c('Coventry City', 'COV', 'Coventry', '#6CABDD', '#FFFFFF'),
    c('Hull City', 'HUL', 'Hull', '#F5A12D', '#000000'),
  ],
  2: [
    c('West Ham United', 'WHU', 'West Ham', '#7A263A', '#1BB1E7'),
    c('Wolverhampton Wanderers', 'WOL', 'Wolves', '#FDB913', '#231F20'),
    c('Southampton', 'SOU', 'Southampton', '#D71920', '#FFFFFF'),
    c('Sheffield United', 'SHU', 'Sheff Utd', '#EE2737', '#FFFFFF'),
    c('Burnley', 'BUR', 'Burnley', '#6C1D45', '#99D6EA'),
    c('West Bromwich Albion', 'WBA', 'West Brom', '#122F67', '#FFFFFF'),
    c('Middlesbrough', 'MID', 'Boro', '#E11B22', '#FFFFFF'),
    c('Birmingham City', 'BIR', 'Birmingham', '#0000FF', '#FFFFFF'),
    c('Norwich City', 'NOR', 'Norwich', '#FFF200', '#00A650'),
    c('Stoke City', 'STK', 'Stoke', '#E03A3E', '#FFFFFF'),
    c('Watford', 'WAT', 'Watford', '#FBEE23', '#ED2127'),
    c('Swansea City', 'SWA', 'Swansea', '#FFFFFF', '#121212'),
    c('Cardiff City', 'CAR', 'Cardiff', '#0070B5', '#FFFFFF'),
    c('Blackburn Rovers', 'BLB', 'Blackburn', '#009EE0', '#FFFFFF'),
    c('Derby County', 'DER', 'Derby', '#FFFFFF', '#111111'),
    c('Queens Park Rangers', 'QPR', 'QPR', '#1D5BA4', '#FFFFFF'),
    c('Millwall', 'MIL', 'Millwall', '#001D5E', '#FFFFFF'),
    c('Portsmouth', 'POR', 'Portsmouth', '#001489', '#FFFFFF'),
    c('Preston North End', 'PNE', 'Preston', '#FFFFFF', '#1B2A4A'),
    c('Wrexham', 'WRE', 'Wrexham', '#E4002B', '#FFFFFF'),
  ],
  3: [
    c('Leicester City', 'LEI', 'Leicester', '#003090', '#FDBE11'),
    c('Sheffield Wednesday', 'SHW', 'Sheff Wed', '#0066B3', '#FFFFFF'),
    c('Luton Town', 'LUT', 'Luton', '#F78F1E', '#002D62'),
    c('Oxford United', 'OXF', 'Oxford Utd', '#FDE100', '#002147'),
    c('Huddersfield Town', 'HUD', 'Huddersfield', '#0E63AD', '#FFFFFF'),
    c('Plymouth Argyle', 'PLY', 'Plymouth', '#00573F', '#FFFFFF'),
    c('Reading', 'REA', 'Reading', '#004494', '#FFFFFF'),
    c('Stockport County', 'STO', 'Stockport', '#005CA9', '#FFFFFF'),
    c('Bradford City', 'BRA', 'Bradford', '#6B1D2F', '#F5A623'),
    c('Barnsley', 'BAR', 'Barnsley', '#E51A2E', '#FFFFFF'),
    c('Wigan Athletic', 'WIG', 'Wigan', '#1D59AF', '#FFFFFF'),
    c('Blackpool', 'BPL', 'Blackpool', '#F68712', '#FFFFFF'),
    c('Peterborough United', 'PET', 'Peterborough', '#0054A6', '#FFFFFF'),
    c('Milton Keynes Dons', 'MKD', 'MK Dons', '#FFFFFF', '#B89742'),
    c('Wycombe Wanderers', 'WYC', 'Wycombe', '#1D2D5C', '#69B3E7'),
    c('Leyton Orient', 'LEY', 'Leyton Orient', '#E30613', '#FFFFFF'),
    c('AFC Wimbledon', 'AFW', 'AFC Wimbledon', '#003399', '#FFD200'),
    c('Notts County', 'NCO', 'Notts County', '#111111', '#FFFFFF'),
    c('Mansfield Town', 'MAN', 'Mansfield', '#F7B500', '#003399'),
    c('Cambridge United', 'CAM', 'Cambridge Utd', '#F7B500', '#111111'),
  ],
  4: [
    c('Rotherham United', 'ROT', 'Rotherham', '#E30613', '#FFFFFF'),
    c('Port Vale', 'PVA', 'Port Vale', '#FFFFFF', '#111111'),
    c('Exeter City', 'EXE', 'Exeter', '#E30613', '#FFFFFF'),
    c('Northampton Town', 'NTN', 'Northampton', '#7C2529', '#FFFFFF'),
    c('Bristol Rovers', 'BRR', 'Bristol Rovers', '#0057B8', '#FFFFFF'),
    c('Swindon Town', 'SWI', 'Swindon', '#E30613', '#FFFFFF'),
    c('Salford City', 'SAL', 'Salford', '#E30613', '#FFFFFF'),
    c('Tranmere Rovers', 'TRA', 'Tranmere', '#FFFFFF', '#0057B8'),
    c('Walsall', 'WAL', 'Walsall', '#E30613', '#FFFFFF'),
    c('Chesterfield', 'CHF', 'Chesterfield', '#004B9B', '#FFFFFF'),
    c('Gillingham', 'GIL', 'Gillingham', '#0057B8', '#FFFFFF'),
    c('Crewe Alexandra', 'CRE', 'Crewe', '#E30613', '#FFFFFF'),
    c('Shrewsbury Town', 'SHR', 'Shrewsbury', '#0057B8', '#FFD200'),
    c('Oldham Athletic', 'OLD', 'Oldham', '#004B9B', '#FFFFFF'),
    c('Rochdale', 'ROC', 'Rochdale', '#0057B8', '#111111'),
    c('York City', 'YOR', 'York', '#C8102E', '#003399'),
    c('Grimsby Town', 'GRI', 'Grimsby', '#111111', '#FFFFFF'),
    c('Colchester United', 'COL', 'Colchester', '#0057B8', '#FFFFFF'),
    c('Barnet', 'BNT', 'Barnet', '#F58220', '#111111'),
    c('Newport County', 'NPT', 'Newport', '#F7B500', '#111111'),
  ],
  5: [
    c('Carlisle United', 'CAU', 'Carlisle', '#0057B8', '#FFFFFF'),
    c('Southend United', 'SND', 'Southend', '#002B5C', '#FFFFFF'),
    c('Harrogate Town', 'HGT', 'Harrogate', '#FFD200', '#111111'),
    c('Barrow', 'BRW', 'Barrow', '#0057B8', '#FFFFFF'),
    c('Forest Green Rovers', 'FGR', 'Forest Green', '#6CC24A', '#111111'),
    c('Yeovil Town', 'YEO', 'Yeovil', '#00843D', '#FFFFFF'),
    c('Hartlepool United', 'HPL', 'Hartlepool', '#0057B8', '#FFFFFF'),
    c('Gateshead', 'GAT', 'Gateshead', '#FFFFFF', '#111111'),
    c('Scunthorpe United', 'SCU', 'Scunthorpe', '#7A263A', '#6CABDD'),
    c('Boreham Wood', 'BWD', 'Boreham Wood', '#FFFFFF', '#111111'),
    c('FC Halifax Town', 'HAL', 'Halifax', '#0057B8', '#FFFFFF'),
    c('Aldershot Town', 'ALD', 'Aldershot', '#E30613', '#0057B8'),
    c('Woking', 'WOK', 'Woking', '#E30613', '#FFFFFF'),
    c('Sutton United', 'SUT', 'Sutton', '#F7B500', '#5C3A21'),
    c('Kidderminster Harriers', 'KID', 'Kidderminster', '#E30613', '#FFFFFF'),
    c('Solihull Moors', 'SOL', 'Solihull', '#FFD200', '#003399'),
    c('Altrincham', 'ALT', 'Altrincham', '#E30613', '#FFFFFF'),
    c('Wealdstone', 'WEA', 'Wealdstone', '#0057B8', '#FFFFFF'),
    c('Boston United', 'BOS', 'Boston Utd', '#F7B500', '#111111'),
    c('AFC Fylde', 'FYL', 'AFC Fylde', '#FFFFFF', '#002B5C'),
  ],
  6: [
    c('Morecambe', 'MOR', 'Morecambe', '#E30613', '#FFFFFF'),
    c('Torquay United', 'TOR', 'Torquay', '#FFD200', '#0057B8'),
    c('Dagenham & Redbridge', 'DAG', 'Dag & Red', '#E30613', '#0057B8'),
    c('Chester', 'CHS', 'Chester', '#0057B8', '#FFFFFF'),
    c('Hereford', 'HER', 'Hereford', '#FFFFFF', '#111111'),
    c('Macclesfield', 'MAC', 'Macclesfield', '#0057B8', '#FFFFFF'),
    c('South Shields', 'SSH', 'South Shields', '#7A263A', '#FFFFFF'),
    c('Ebbsfleet United', 'EBB', 'Ebbsfleet', '#E30613', '#FFFFFF'),
    c('Maidstone United', 'MDS', 'Maidstone', '#F7B500', '#111111'),
    c('Darlington', 'DAR', 'Darlington', '#111111', '#FFFFFF'),
    c('Dorking Wanderers', 'DOR', 'Dorking', '#E30613', '#FFFFFF'),
    c('AFC Telford United', 'TEL', 'AFC Telford', '#FFFFFF', '#111111'),
    c('Chorley', 'CHO', 'Chorley', '#111111', '#FFFFFF'),
    c('Scarborough Athletic', 'SCA', 'Scarborough', '#E30613', '#FFFFFF'),
    c('Chelmsford City', 'CHM', 'Chelmsford', '#7A263A', '#FFFFFF'),
    c('Dover Athletic', 'DOV', 'Dover', '#FFFFFF', '#111111'),
    c('Maidenhead United', 'MDH', 'Maidenhead', '#111111', '#FFFFFF'),
    c('Southport', 'SPT', 'Southport', '#F7B500', '#111111'),
    c('Truro City', 'TRU', 'Truro', '#FFFFFF', '#111111'),
    c('Braintree Town', 'BRT', 'Braintree', '#F58220', '#0057B8'),
  ],
};

/** Clásicos históricos (simétricos), siempre dentro de la misma división inicial. */
export const REAL_RIVALS: readonly (readonly [string, string])[] = [
  ['Arsenal', 'Tottenham Hotspur'], ['Liverpool', 'Everton'], ['Manchester United', 'Manchester City'],
  ['Newcastle United', 'Sunderland'], ['Chelsea', 'Fulham'], ['Crystal Palace', 'Brighton & Hove Albion'],
  ['Aston Villa', 'Coventry City'], ['Leeds United', 'Hull City'], ['Brentford', 'Bournemouth'], ['Nottingham Forest', 'Ipswich Town'],

  ['West Ham United', 'Millwall'], ['Wolverhampton Wanderers', 'West Bromwich Albion'], ['Portsmouth', 'Southampton'],
  ['Cardiff City', 'Swansea City'], ['Blackburn Rovers', 'Burnley'], ['Birmingham City', 'Derby County'],
  ['Middlesbrough', 'Preston North End'], ['Norwich City', 'Watford'], ['Stoke City', 'Queens Park Rangers'], ['Sheffield United', 'Wrexham'],

  ['AFC Wimbledon', 'Milton Keynes Dons'], ['Bradford City', 'Huddersfield Town'], ['Blackpool', 'Wigan Athletic'],
  ['Notts County', 'Mansfield Town'], ['Peterborough United', 'Cambridge United'], ['Sheffield Wednesday', 'Barnsley'],
  ['Reading', 'Oxford United'], ['Luton Town', 'Wycombe Wanderers'], ['Leicester City', 'Stockport County'], ['Plymouth Argyle', 'Leyton Orient'],

  ['Oldham Athletic', 'Rochdale'], ['Port Vale', 'Crewe Alexandra'], ['Walsall', 'Shrewsbury Town'],
  ['Bristol Rovers', 'Swindon Town'], ['Rotherham United', 'Chesterfield'], ['York City', 'Grimsby Town'],
  ['Tranmere Rovers', 'Salford City'], ['Exeter City', 'Newport County'], ['Gillingham', 'Colchester United'], ['Northampton Town', 'Barnet'],

  ['Aldershot Town', 'Woking'], ['Carlisle United', 'Barrow'], ['Hartlepool United', 'Gateshead'],
  ['Scunthorpe United', 'Boston United'], ['Yeovil Town', 'Forest Green Rovers'], ['Kidderminster Harriers', 'Solihull Moors'],
  ['Harrogate Town', 'FC Halifax Town'], ['Boreham Wood', 'Wealdstone'], ['Southend United', 'Sutton United'], ['Altrincham', 'AFC Fylde'],

  ['Hereford', 'AFC Telford United'], ['Chester', 'Macclesfield'], ['South Shields', 'Darlington'],
  ['Ebbsfleet United', 'Maidstone United'], ['Torquay United', 'Truro City'], ['Dagenham & Redbridge', 'Chelmsford City'],
  ['Chorley', 'Southport'], ['Dorking Wanderers', 'Dover Athletic'], ['Morecambe', 'Scarborough Athletic'], ['Maidenhead United', 'Braintree Town'],
];
