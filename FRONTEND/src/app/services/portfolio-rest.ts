import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '@environments/environment';
import {
  ILot,
  IPortfolio,
  IPortfolioId,
  IPortfolioIds,
  IResponse,
} from '@interfaces/portfolio.interface';
import { ITransferData } from 'app/interfaces/transfer.interface';

@Injectable({
  providedIn: 'root',
})
export class PortfolioRestService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/api/portfolio`;

  getPortfolio(): Observable<IPortfolio> {
    return this.http.get<IResponse>(this.baseUrl).pipe(
      map(response => response.data),
      catchError(this.handleError)
    );
  }

  getPortfolioIds(): Observable<IPortfolioId[]> {
    return this.http.get<IPortfolioIds>(`${this.baseUrl}/ids`).pipe(
      map(response => response.data),
      catchError(this.handleError)
    );
  }

  refreshPortfolio(requiredIsin?: string): Observable<IPortfolio> {
    return this.http
      .post<IResponse>(`${this.baseUrl}/refresh`, requiredIsin ? { requiredIsin } : {})
      .pipe(
        map(response => response.data),
        catchError(this.handleError)
      );
  }

  addPortfolioItem(item: {
    isin: string;
    name: string;
    type: string;
    link: string;
    lots?: ILot[];
  }): Observable<IResponse> {
    return this.http
      .post<IResponse>(`${this.baseUrl}/add`, item)
      .pipe(catchError(this.handleError));
  }

  addLot(isin: string, lot: ILot): Observable<IResponse> {
    return this.http
      .post<IResponse>(`${this.baseUrl}/${isin}/add`, lot)
      .pipe(catchError(this.handleError));
  }

  updateLot(isin: string, lot: ILot): Observable<IResponse> {
    return this.http
      .put<IResponse>(`${this.baseUrl}/${isin}/${encodeURIComponent(lot.id)}`, {
        ...lot,
        transferDate: lot.transferDate ?? null,
        sourceIsin: lot.sourceIsin ?? null,
        sourceLotId: lot.sourceLotId ?? null,
        operationPPU: lot.operationPPU ?? null,
        operationAmount: lot.operationAmount ?? null,
        isTransfer: lot.isTransfer ?? null,
      })
      .pipe(catchError(this.handleError));
  }

  sellShares(
    isin: string,
    sell: { qtyToSell: number; sellPrice: number; commission: number }
  ): Observable<IResponse> {
    return this.http
      .post<IResponse>(`${this.baseUrl}/${isin}/sell`, sell)
      .pipe(catchError(this.handleError));
  }

  applySplit(
    isin: string,
    split: { oldShares: number; newShares: number; adjustPrices: boolean }
  ): Observable<IResponse> {
    return this.http
      .post<IResponse>(`${this.baseUrl}/${encodeURIComponent(isin)}/split`, split)
      .pipe(
        catchError((error: HttpErrorResponse) =>
          throwError(
            () =>
              new Error(
                error.error?.message || 'Unable to apply split. Please try again.'
              )
          )
        )
      );
  }

  transferFunds(sourceIsin: string, transfer: ITransferData): Observable<IResponse> {
    return this.http
      .post<IResponse>(`${this.baseUrl}/${sourceIsin}/transfer`, transfer)
      .pipe(catchError(this.handleError));
  }

  deleteItem(isin: string): Observable<IResponse> {
    return this.http
      .delete<IResponse>(`${this.baseUrl}/${isin}`)
      .pipe(catchError(this.handleError));
  }

  deleteLot(isin: string, lotId: string): Observable<IResponse> {
    return this.http
      .delete<IResponse>(`${this.baseUrl}/${isin}/${lotId}`)
      .pipe(catchError(this.handleError));
  }

  exportPortfolio(): Observable<unknown[]> {
    return this.http
      .get<unknown[]>(`${this.baseUrl}/export`)
      .pipe(catchError(this.handleError));
  }

  importPortfolio(data: unknown[]): Observable<IResponse> {
    return this.http
      .post<IResponse>(`${this.baseUrl}/import`, data)
      .pipe(catchError(this.handleError));
  }

  reorderPortfolio(isins: string[]): Observable<IResponse> {
    return this.http
      .post<IResponse>(`${this.baseUrl}/reorder`, { isins })
      .pipe(catchError(this.handleError));
  }

  filterEmptyItems(portfolio: IPortfolio): IPortfolio {
    const filteredItems = portfolio.items.filter(item => item.numShares > 0);
    return { ...portfolio, items: filteredItems };
  }

  private handleError(error: HttpErrorResponse) {
    console.error('API Error:', error);
    return throwError(
      () => new Error('Something went wrong with the API. Please try again later.')
    );
  }
}
