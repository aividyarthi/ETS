/**
 * A row ID: the integer range of the Postgres `integer` columns. 0 is allowed so `/tags/0` keeps its legacy 404.
 * @isInt
 * @minimum 0
 * @maximum 2147483647
 */
export type Id = number;
