import type { FloorTable, TableInfo } from '../types';
import {
  alignTableToWall,
  clampTableToShop,
  WALL_CD_ANGLE_DEG,
} from '../utils/floorGeometry';

const RAW_DEFAULT_TABLES: FloorTable[] = [
  // Wall A-B (16m, 0°) — Main Dining
  alignTableToWall(
    {
      number: '01',
      label: 'Table 01',
      token: 'tbl_vdp_01',
      zone: 'Main Dining',
      seats: 4,
      x: 2.0,
      y: 0.8,
      width: 1.5,
      depth: 1.0,
      rotation: 0,
      shape: 'rect',
    },
    'AB'
  ),
  alignTableToWall(
    {
      number: '02',
      label: 'Table 02',
      token: 'tbl_vdp_02',
      zone: 'Main Dining',
      seats: 4,
      x: 5.0,
      y: 0.8,
      width: 1.5,
      depth: 1.0,
      rotation: 0,
      shape: 'rect',
    },
    'AB'
  ),
  alignTableToWall(
    {
      number: '03',
      label: 'Table 03',
      token: 'tbl_vdp_03',
      zone: 'Main Dining',
      seats: 2,
      x: 8.0,
      y: 0.8,
      width: 1.0,
      depth: 1.0,
      rotation: 0,
      shape: 'round',
    },
    'AB'
  ),
  alignTableToWall(
    {
      number: '04',
      label: 'Table 04',
      token: 'tbl_vdp_04',
      zone: 'Main Dining',
      seats: 4,
      x: 11.0,
      y: 0.8,
      width: 1.5,
      depth: 1.0,
      rotation: 0,
      shape: 'rect',
    },
    'AB'
  ),
  alignTableToWall(
    {
      number: '05',
      label: 'Table 05',
      token: 'tbl_vdp_05',
      zone: 'Main Dining',
      seats: 2,
      x: 13.8,
      y: 0.8,
      width: 1.0,
      depth: 1.0,
      rotation: 0,
      shape: 'round',
    },
    'AB'
  ),

  // Center Floor — Main Dining & Family Booths
  clampTableToShop({
    number: '06',
    label: 'Table 06',
    token: 'tbl_vdp_06',
    zone: 'Main Dining',
    seats: 4,
    x: 3.4,
    y: 3.6,
    width: 1.5,
    depth: 1.0,
    rotation: 0,
    shape: 'rect',
    alignedWall: null,
  }),
  clampTableToShop({
    number: '07',
    label: 'Table 07',
    token: 'tbl_vdp_07',
    zone: 'Family Booth',
    seats: 6,
    x: 7.4,
    y: 3.8,
    width: 2.1,
    depth: 1.1,
    rotation: 0,
    shape: 'booth',
    alignedWall: null,
  }),
  clampTableToShop({
    number: '08',
    label: 'Table 08',
    token: 'tbl_vdp_08',
    zone: 'Family Booth',
    seats: 6,
    x: 11.2,
    y: 4.0,
    width: 2.1,
    depth: 1.1,
    rotation: 0,
    shape: 'booth',
    alignedWall: null,
  }),

  // Wall B-C (10m, 90°) — Family Booths
  alignTableToWall(
    {
      number: '09',
      label: 'Table 09',
      token: 'tbl_vdp_09',
      zone: 'Family Booth',
      seats: 6,
      x: 15.2,
      y: 3.6,
      width: 2.1,
      depth: 1.1,
      rotation: 90,
      shape: 'booth',
    },
    'BC'
  ),
  alignTableToWall(
    {
      number: '10',
      label: 'Table 10',
      token: 'tbl_vdp_10',
      zone: 'Family Booth',
      seats: 8,
      x: 15.2,
      y: 7.2,
      width: 2.4,
      depth: 1.1,
      rotation: 90,
      shape: 'booth',
    },
    'BC'
  ),

  // Wall C-D (16.28m, 10.62°) — Mall Atrium
  alignTableToWall(
    {
      number: '11',
      label: 'Table 11',
      token: 'tbl_vdp_11',
      zone: 'Mall Atrium',
      seats: 4,
      x: 4.0,
      y: 7.1,
      width: 1.6,
      depth: 1.0,
      rotation: WALL_CD_ANGLE_DEG,
      shape: 'rect',
    },
    'CD'
  ),
  alignTableToWall(
    {
      number: '12',
      label: 'Table 12',
      token: 'tbl_vdp_12',
      zone: 'Mall Atrium',
      seats: 4,
      x: 11.4,
      y: 8.46,
      width: 1.6,
      depth: 1.0,
      rotation: WALL_CD_ANGLE_DEG,
      shape: 'rect',
    },
    'CD'
  ),
];

export const DEFAULT_FLOOR_TABLES: FloorTable[] = RAW_DEFAULT_TABLES;

export const TABLES: TableInfo[] = DEFAULT_FLOOR_TABLES;
