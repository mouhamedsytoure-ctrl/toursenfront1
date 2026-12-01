import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = localStorage.getItem('token');
  if (token) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  } else {
    req = req.clone({ setHeaders: { Accept: 'application/json' } });
  }

  return next(req).pipe(
    catchError((err: unknown) => {
      // 401 avec un jeton = session expiree (30 jours), compte desactive ou acces reinitialise :
      // on nettoie et on renvoie vers la connexion au lieu de laisser des ecrans vides en erreur.
      // Rechargement complet volontaire : AuthService relit le localStorage vide au demarrage
      // (et l'injecter ici creerait une dependance circulaire avec HttpClient).
      if (err instanceof HttpErrorResponse && err.status === 401 && token) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        if (!location.pathname.startsWith('/login')) {
          location.assign('/login?session=expiree');
        }
      }
      return throwError(() => err);
    }),
  );
};
