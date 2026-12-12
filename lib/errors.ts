/** Kesalahan yang pesannya aman dan berguna untuk ditampilkan ke pengguna. */
export class UserError extends Error {
  override name = "UserError";
}
